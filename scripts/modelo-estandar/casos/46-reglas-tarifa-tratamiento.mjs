// C5.8c: regla de tratamiento en tarifas por ítem (puerto TARIFF_ITEM_RULES). Con Residuos: crear sin tratamiento,
// con un tratamiento que no existe y con uno que no aplica al ítem se rechaza con el mismo mensaje de siempre;
// cambiar el ítem a uno al que el tratamiento no aplica también. Debe dar lo mismo antes y después de C5.8c.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const stamp = Date.now().toString().slice(-6);
const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[itemId, treatmentId]] = sql(`select r.item_type_id, r.treatment_id from waste_treatment_rules r
  join item_types i on i.id = r.item_type_id and i.deleted_at is null and i.organization_id = '${ORG}'
  join waste_treatments w on w.id = r.treatment_id and w.deleted_at is null
  order by r.item_type_id, r.treatment_id limit 1`);
const [[otherItemId]] = sql(`select i.id from item_types i where i.organization_id = '${ORG}' and i.deleted_at is null
  and not exists (select 1 from waste_treatment_rules r where r.item_type_id = i.id and r.treatment_id = '${treatmentId}')
  order by i.id limit 1`);
const [[unitId]] = sql(`select u.id from parameters u join parameter_types t on t.id = u.parameter_type_id and t.code = 'UNIDAD_MEDIDA'
  where u.organization_id = '${ORG}' and u.deleted_at is null and not exists (
    select 1 from tariffs x join tariff_waste_dimensions d on d.tariff_id = x.id
    where x.item_type_id = '${itemId}' and d.treatment_id = '${treatmentId}' and x.measurement_unit_id = u.id and x.deleted_at is null)
  order by u.code limit 1`);

const body = (extra = {}) => ({
  name: `Tarifa F46 ${stamp}`,
  value: 1000,
  wasteTypeId: itemId,
  tratamientoId: treatmentId,
  measurementUnitId: unitId,
  ...extra,
});
const message = (r) => `${r.status} ${r.body?.message ?? ''}`;

const missing = await call(bioger, 'POST', 'tarifas-residuo', body({ tratamientoId: undefined }));
check('1. Sin tratamiento se rechaza', missing.status === 400 && missing.body?.message === 'Seleccione un tratamiento.', message(missing));

const unknown = await call(bioger, 'POST', 'tarifas-residuo', body({ tratamientoId: '01a00000-0000-7000-8000-000000000000' }));
check('2. Con un tratamiento que no existe se rechaza', unknown.status === 400 && unknown.body?.message === 'Tratamiento no válido.', message(unknown));

const unlinked = await call(bioger, 'POST', 'tarifas-residuo', body({ wasteTypeId: otherItemId }));
check('3. Con un tratamiento que no aplica al ítem se rechaza', unlinked.status === 400 && unlinked.body?.message === 'El tratamiento no está asociado al tipo de residuo seleccionado.', message(unlinked));

const created = await call(bioger, 'POST', 'tarifas-residuo', body());
check('4. Con tratamiento que aplica se crea', created.ok && created.data.tratamientoId === treatmentId, message(created));
if (created.ok) {
  const id = created.data.id;
  const moved = await call(bioger, 'PATCH', `tarifas-residuo/${id}`, { wasteTypeId: otherItemId });
  check('5. Cambiar a un ítem al que el tratamiento no aplica se rechaza', moved.status === 400 && moved.body?.message === 'El tratamiento no está asociado al tipo de residuo seleccionado.', message(moved));
  const renamed = await call(bioger, 'PATCH', `tarifas-residuo/${id}`, { name: `Tarifa F46 editada ${stamp}` });
  check('6. Editar sin tratamiento conserva el que tenía', renamed.ok && renamed.data.tratamientoId === treatmentId, message(renamed));
  await call(bioger, 'DELETE', `tarifas-residuo/${id}`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
