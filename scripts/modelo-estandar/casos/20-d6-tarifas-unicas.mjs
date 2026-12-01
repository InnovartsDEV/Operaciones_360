// Comprobación de D6.2a · tabla única de tarifas (tariffs + tariff_waste_dimensions).
// Mientras la app siga escribiendo en tarifa_residuo y tarifa_vehiculo, la base copia cada cambio. Se
// comprueba que todo esté igual y se crean, editan, cambian de estado y borran tarifas por la API real.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const sqlFails = (query) => {
  try {
    sql(query);
    return false;
  } catch {
    return true;
  }
};

const DIFF_WASTE = `select count(*) from tarifa_residuo r
  left join tariffs t on t.id = r.id
  left join tariff_waste_dimensions d on d.tariff_id = r.id
  where t.id is null or d.tariff_id is null or t.basis <> 'ITEM_UNIT'
     or (t.organization_id, t.name, t.item_type_id, t.measurement_unit_id, t.value, t.annual_increase_percent, t.status, t.expires_at,
         t.value_updated_at, t.deleted_at, t.created_at, d.treatment_id)
        is distinct from
        (r.organization_id, r.name, r.waste_type_id, r.measurement_unit_id, r.value, r.annual_increase_percent, r.status, r.expires_at,
         r.value_updated_at at time zone 'UTC', r.deleted_at at time zone 'UTC', r.created_at at time zone 'UTC', r.tratamiento_id)`;
const DIFF_VEHICLE = `select count(*) from tarifa_vehiculo v
  left join tariffs t on t.id = v.id
  where t.id is null or t.basis <> 'VEHICLE_TYPE'
     or (t.organization_id, t.name, t.vehicle_type_id, t.value, t.annual_increase_percent, t.status, t.expires_at,
         t.value_updated_at, t.deleted_at, t.created_at)
        is distinct from
        (v.organization_id, v.name, v.vehicle_type_id, v.value, v.annual_increase_percent, v.status, v.expires_at,
         v.value_updated_at at time zone 'UTC', v.deleted_at at time zone 'UTC', v.created_at at time zone 'UTC')`;
const differences = () => {
  const [[w]] = sql(DIFF_WASTE);
  const [[v]] = sql(DIFF_VEHICLE);
  return `${w}/${v}`;
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[total, olds, extra]] = sql(`select (select count(*) from tariffs), (select count(*) from tarifa_residuo) + (select count(*) from tarifa_vehiculo),
  (select count(*) from tariffs t where not exists (select 1 from tarifa_residuo r where r.id = t.id) and not exists (select 1 from tarifa_vehiculo v where v.id = t.id))`);
check('tariffs tiene exactamente las tarifas de residuo y de vehículo', total === olds && extra === '0', `${total} en tariffs, ${olds} en las viejas, ${extra} sobrantes`);
check('Cada tarifa está igual en la tabla única (residuo/vehículo distintas)', differences() === '0/0', differences());

const [[wasteTypeId, treatmentId, kg]] = sql(`select t.waste_type_id, t.tratamiento_id, u.id from tarifa_residuo t
  join item_types i on i.id = t.waste_type_id and i.deleted_at is null
  join waste_treatments w on w.id = t.tratamiento_id and w.deleted_at is null
  join parameters u on u.organization_id = t.organization_id and u.deleted_at is null
  join parameter_types ut on ut.id = u.parameter_type_id and ut.code = 'UNIDAD_MEDIDA'
  where t.organization_id = '${ORG}' and t.deleted_at is null
    and not exists (select 1 from tarifa_residuo o where o.waste_type_id = t.waste_type_id and o.tratamiento_id = t.tratamiento_id
      and o.measurement_unit_id = u.id and o.deleted_at is null)
  order by t.created_at, u.code limit 1`);
const created = await call(bioger, 'POST', 'tarifas-residuo', {
  name: 'Tarifa D6.2a residuo',
  value: 1234.5,
  wasteTypeId,
  tratamientoId: treatmentId,
  measurementUnitId: kg,
});
check('BIOGER crea una tarifa de residuo por la API', created.ok, created.ok ? created.data.id : JSON.stringify(created.body).slice(0, 300));
if (created.ok) {
  const id = created.data.id;
  const [[basis, treatment]] = sql(`select t.basis, d.treatment_id from tariffs t join tariff_waste_dimensions d on d.tariff_id = t.id where t.id = '${id}'`);
  check('Queda en la tabla única como ITEM_UNIT con su tratamiento', basis === 'ITEM_UNIT' && treatment === treatmentId, `${basis} ${treatment.slice(-4)}`);
  const edited = await call(bioger, 'PATCH', `tarifas-residuo/${id}`, { value: 2000 });
  const [[value]] = sql(`select value from tariffs where id = '${id}'`);
  check('Al editar el valor, la tabla única lo sigue', edited.ok && value === '2000.00', `${edited.status} ${value}`);
  const inactive = await call(bioger, 'PATCH', `tarifas-residuo/${id}/status`, { status: 'INACTIVA' });
  const [[status]] = sql(`select status from tariffs where id = '${id}'`);
  check('Al cambiar el estado, la tabla única lo sigue', inactive.ok && status === 'INACTIVA', `${inactive.status} ${status}`);
  const removed = await call(bioger, 'DELETE', `tarifas-residuo/${id}`);
  const [[deleted]] = sql(`select (deleted_at is not null)::text from tariffs where id = '${id}'`);
  check('Al borrarla, la tabla única la marca borrada', removed.ok && deleted === 'true', `${removed.status} ${deleted}`);
}

const [[vehicleTariffId, vehicleValue]] = sql(`select id, value from tarifa_vehiculo where organization_id = '${ORG}' and deleted_at is null order by created_at limit 1`);
const vehicle = await call(bioger, 'PATCH', `tarifas-vehiculo/${vehicleTariffId}`, { value: 777777 });
const [[vehicleBasis, newValue, dims]] = sql(`select t.basis, t.value, (select count(*) from tariff_waste_dimensions d where d.tariff_id = t.id) from tariffs t where t.id = '${vehicleTariffId}'`);
check('BIOGER edita una tarifa de vehículo y la tabla única la sigue, sin datos de residuos', vehicle.ok && vehicleBasis === 'VEHICLE_TYPE' && newValue === '777777.00' && dims === '0', `${vehicle.status} ${vehicleBasis} ${newValue} ${dims}`);
await call(bioger, 'PATCH', `tarifas-vehiculo/${vehicleTariffId}`, { value: Number(vehicleValue) });

check('Todo sigue igual después de los cambios', differences() === '0/0', differences());
check('Una tarifa por ítem sin unidad se rechaza (CHECK)', sqlFails(`update tariffs set measurement_unit_id = null where basis = 'ITEM_UNIT' and id = (select id from tariffs where basis = 'ITEM_UNIT' limit 1)`));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
