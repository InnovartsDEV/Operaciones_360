// Comprobación de las ediciones parciales (hallazgos H12 y H15 y los demás esquemas con el mismo patrón).
// Editar solo un campo por la API real (puerto 3001) no debe pisar lo que no se envió: la tripulación de una ruta
// fija, los atributos de un tipo de parámetro, el estado de un parámetro, los datos de un cliente, las marcas de un
// tipo de residuo ni el estado de un área. Cada registro se deja como estaba.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[routeId, routeName]] = sql(`select id, name from route_templates
  where organization_id = '${ORG}' and deleted_at is null and is_active order by created_at limit 1`);
const [[existingCrew]] = sql(`select count(*) from route_template_crew_members where route_template_id = '${routeId}'`);
const seeded = existingCrew === '0'
  ? await call(bioger, 'PATCH', `route-templates/${routeId}`, {
    crew: [
      { name: 'Ayudante Uno', documentNumber: '1000001', role: 'Ayudante' },
      { name: 'Ayudante Dos', documentNumber: '1000002', role: 'Ayudante' },
    ],
  })
  : { ok: true };
const [[crewBefore]] = sql(`select count(*) from route_template_crew_members where route_template_id = '${routeId}'`);
const route = await call(bioger, 'PATCH', `route-templates/${routeId}`, { name: `${routeName} (editada)` });
const [[crewAfter]] = sql(`select count(*) from route_template_crew_members where route_template_id = '${routeId}'`);
check('Editar solo el nombre de una ruta fija conserva su tripulación', seeded.ok && crewBefore !== '0' && route.ok && crewAfter === crewBefore, `${route.status} ${crewBefore} → ${crewAfter}`);
await call(bioger, 'PATCH', `route-templates/${routeId}`, { name: routeName });

const createdType = await call(bioger, 'POST', 'parameter-types', {
  code: `PRUEBA_PARCIAL_${Date.now().toString(36).toUpperCase()}`,
  name: 'Tipo de prueba de edición parcial',
  attributeDefinitions: [
    { name: 'color', label: 'Color', type: 'STRING' },
    { name: 'peso', label: 'Peso', type: 'NUMBER', displayOrder: 1 },
  ],
});
const typeId = createdType.data?.id;
const type = typeId ? await call(bioger, 'PATCH', `parameter-types/${typeId}`, { name: 'Tipo de prueba editado' }) : createdType;
const [[attributesAfter] = ['0']] = typeId ? sql(`select count(*) from parameter_type_attributes where parameter_type_id = '${typeId}'`) : [];
check('Editar solo el nombre de un tipo de parámetro conserva sus atributos', createdType.ok && type.ok && attributesAfter === '2', `${type.status} 2 → ${attributesAfter}`);
if (typeId) await call(bioger, 'DELETE', `parameter-types/${typeId}`);

const [[parameterId, parameterName, parameterAttributes]] = sql(`select id, name, attributes::text from parameters
  where organization_id = '${ORG}' and deleted_at is null and active and attributes::text not in ('{}', 'null')
  order by created_at limit 1`);
const deactivated = await call(bioger, 'PATCH', `parameters/${parameterId}/active`, { active: false });
const parameter = await call(bioger, 'PATCH', `parameters/${parameterId}`, { name: parameterName });
const [[parameterActive, attributesNow]] = sql(`select active::text, attributes::text from parameters where id = '${parameterId}'`);
check('Editar solo el nombre de un parámetro inactivo no lo reactiva ni borra sus atributos', deactivated.ok && parameter.ok && parameterActive === 'false' && attributesNow === parameterAttributes, `${parameter.status} activo=${parameterActive}`);
await call(bioger, 'PATCH', `parameters/${parameterId}/active`, { active: true });

const [[clientId, clientName, cityBefore, delinquentBefore, creditBefore]] = sql(`select id, name, coalesce(city, ''), days_delinquent, credit_status from clients
  where organization_id = '${ORG}' and deleted_at is null and coalesce(city, '') <> '' order by created_at limit 1`);
const client = await call(bioger, 'PATCH', `clients/${clientId}`, { name: clientName });
const [[cityAfter, delinquentAfter, creditAfter]] = sql(`select coalesce(city, ''), days_delinquent, credit_status from clients where id = '${clientId}'`);
check('Editar solo el nombre de un cliente conserva su ciudad, mora y estado de crédito', client.ok && cityAfter === cityBefore && delinquentAfter === delinquentBefore && creditAfter === creditBefore, `${client.status} ${cityBefore}/${delinquentBefore}/${creditBefore} → ${cityAfter}/${delinquentAfter}/${creditAfter}`);

const [[wasteTypeId, wasteTypeName, hazardousBefore]] = sql(`select i.id, i.name, p.hazardous::text from item_types i
  join item_type_waste_profiles p on p.item_type_id = i.id
  where i.organization_id = '${ORG}' and i.deleted_at is null and p.hazardous order by i.created_at limit 1`);
const wasteType = await call(bioger, 'PATCH', `items/${wasteTypeId}`, { name: wasteTypeName });
const [[hazardousAfter]] = sql(`select hazardous::text from item_type_waste_profiles where item_type_id = '${wasteTypeId}'`);
check('Editar solo el nombre de un tipo de residuo peligroso lo deja peligroso (H12)', wasteType.ok && hazardousAfter === hazardousBefore, `${wasteType.status} ${hazardousBefore} → ${hazardousAfter}`);

const createdArea = await call(bioger, 'POST', 'areas', { code: `PRUEBA-${Date.now().toString(36)}`, name: 'Área de prueba de edición parcial' });
const areaId = createdArea.data?.id;
const areaOff = areaId ? await call(bioger, 'PATCH', `areas/${areaId}/active`, { active: false }) : createdArea;
const area = areaId ? await call(bioger, 'PATCH', `areas/${areaId}`, { name: 'Área de prueba editada' }) : createdArea;
const [[areaActive] = ['sin área']] = areaId ? sql(`select active::text from areas where id = '${areaId}'`) : [];
check('Editar solo el nombre de un área inactiva no la reactiva', createdArea.ok && areaOff.ok && area.ok && areaActive === 'false', `${area.status} activa=${areaActive}`);
if (areaId) await call(bioger, 'DELETE', `areas/${areaId}`);

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
