// Comprobación de D6.2 · tabla única de tarifas (tariffs + tariff_waste_dimensions).
// D6.2a: mientras la app escribía en tarifa_residuo y tarifa_vehiculo, la base copiaba cada cambio y se
// comprueba que todo esté igual. Desde D6.2b las tablas viejas no existen y la app escribe en tariffs.
// En los dos casos se crean, editan, cambian de estado y borran tarifas por la API real.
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
const [[oldTables]] = sql(`select (to_regclass('tarifa_residuo') is not null)::text`);
const OLD = oldTables === 'true';
const RES = OLD
  ? 'tarifa_residuo'
  : `(select t.*, t.item_type_id as waste_type_id, d.treatment_id as tratamiento_id from tariffs t
      join tariff_waste_dimensions d on d.tariff_id = t.id where t.basis = 'ITEM_UNIT')`;
const VEH = OLD ? 'tarifa_vehiculo' : `(select * from tariffs where basis = 'VEHICLE_TYPE')`;
const differences = () => {
  if (!OLD) return '0/0';
  const [[w]] = sql(DIFF_WASTE);
  const [[v]] = sql(DIFF_VEHICLE);
  return `${w}/${v}`;
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[total, olds, extra]] = sql(`select (select count(*) from tariffs), (select count(*) from ${RES} r) + (select count(*) from ${VEH} v),
  (select count(*) from tariffs t where not exists (select 1 from ${RES} r where r.id = t.id) and not exists (select 1 from ${VEH} v where v.id = t.id))`);
check('tariffs tiene exactamente las tarifas de residuo y de vehículo, cada una con su tipo', total === olds && extra === '0', `${total} en tariffs, ${olds} por tipo, ${extra} sin tipo`);
check('Cada tarifa está igual en la tabla única (residuo/vehículo distintas)', differences() === '0/0', differences());

const [[wasteTypeId, treatmentId, kg]] = sql(`select t.waste_type_id, t.tratamiento_id, u.id from ${RES} t
  join item_types i on i.id = t.waste_type_id and i.deleted_at is null
  join waste_treatments w on w.id = t.tratamiento_id and w.deleted_at is null
  join parameters u on u.organization_id = t.organization_id and u.deleted_at is null
  join parameter_types ut on ut.id = u.parameter_type_id and ut.code = 'UNIDAD_MEDIDA'
  where t.organization_id = '${ORG}' and t.deleted_at is null
    and not exists (select 1 from ${RES} o where o.waste_type_id = t.waste_type_id and o.tratamiento_id = t.tratamiento_id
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

const [[vehicleTariffId, vehicleValue]] = sql(`select id, value from ${VEH} v where organization_id = '${ORG}' and deleted_at is null order by created_at limit 1`);
const vehicle = await call(bioger, 'PATCH', `tarifas-vehiculo/${vehicleTariffId}`, { value: 777777 });
const [[vehicleBasis, newValue, dims]] = sql(`select t.basis, t.value, (select count(*) from tariff_waste_dimensions d where d.tariff_id = t.id) from tariffs t where t.id = '${vehicleTariffId}'`);
check('BIOGER edita una tarifa de vehículo y la tabla única la sigue, sin datos de residuos', vehicle.ok && vehicleBasis === 'VEHICLE_TYPE' && newValue === '777777.00' && dims === '0', `${vehicle.status} ${vehicleBasis} ${newValue} ${dims}`);
await call(bioger, 'PATCH', `tarifas-vehiculo/${vehicleTariffId}`, { value: Number(vehicleValue) });

check('Todo sigue igual después de los cambios', differences() === '0/0', differences());
check('Una tarifa por ítem sin unidad se rechaza (CHECK)', sqlFails(`update tariffs set measurement_unit_id = null where basis = 'ITEM_UNIT' and id = (select id from tariffs where basis = 'ITEM_UNIT' limit 1)`));

if (!OLD) {
  const [[liveId]] = sql(`select t.id from tariffs t where t.basis = 'ITEM_UNIT' and t.deleted_at is null and t.organization_id = '${ORG}' order by t.created_at limit 1`);
  check('Una segunda tarifa vigente con el mismo ítem, tratamiento y unidad se rechaza', sqlFails(`with copy as (
      insert into tariffs (organization_id, basis, name, item_type_id, measurement_unit_id, value, updated_at)
      select organization_id, basis, name || ' copia', item_type_id, measurement_unit_id, value, now() from tariffs where id = '${liveId}' returning id)
    insert into tariff_waste_dimensions (tariff_id, treatment_id, updated_at)
    select copy.id, d.treatment_id, now() from copy, tariff_waste_dimensions d where d.tariff_id = '${liveId}'`));
  const [[vehicleTariff]] = sql(`select id from tariffs where basis = 'VEHICLE_TYPE' limit 1`);
  check('Una línea de pedido no puede apuntar a una tarifa de vehículo', sqlFails(`update order_lines set tariff_id = '${vehicleTariff}' where id = (select id from order_lines where tariff_id is not null limit 1)`));
  const [[itemTariff]] = sql(`select id from tariffs where basis = 'ITEM_UNIT' limit 1`);
  check('El transporte de un pedido no puede apuntar a una tarifa por ítem', sqlFails(`update order_transports set transport_tariff_id = '${itemTariff}' where order_id = (select order_id from order_transports where transport_tariff_id is not null limit 1)`));
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
