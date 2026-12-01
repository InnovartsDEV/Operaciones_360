// Comprobación de D6.3 · tarifas de cliente en una sola tabla (client_tariffs).
// D6.3a: mientras la app escribe en cliente_tarifa_residuo y cliente_tarifa_vehiculo, la base copia cada cambio
// y se comprueba que todo esté igual. Desde D6.3b las tablas viejas no existen y la app escribe en client_tariffs.
// En los dos casos se asignan, cambian y quitan tarifas a un cliente por la API real (puerto 3001).
import { login, call, sql, ORG, ADMIN, CLIENTE_TARIFA_VERSION } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const sqlError = (query) => {
  try {
    sql(query);
    return '';
  } catch (error) {
    return String(error.stderr ?? error.message);
  }
};

const [[oldTables]] = sql(`select (to_regclass('cliente_tarifa_residuo') is not null)::text`);
const OLD = oldTables === 'true';
const DIFF = `select count(*) from (
    select id, client_id, tarifa_residuo_id as tariff_id, negotiated_value, valid_from, valid_until, created_at at time zone 'UTC' as created_at from cliente_tarifa_residuo
    union all
    select id, client_id, tarifa_vehiculo_id, negotiated_value, valid_from, valid_until, created_at at time zone 'UTC' from cliente_tarifa_vehiculo) o
  full join client_tariffs ct on ct.id = o.id
  join clients c on c.id = coalesce(o.client_id, ct.client_id)
  where o.id is null or ct.id is null
     or (ct.organization_id, ct.client_id, ct.tariff_id, ct.negotiated_value, ct.valid_from, ct.valid_until, ct.created_at)
        is distinct from (c.organization_id, o.client_id, o.tariff_id, o.negotiated_value, o.valid_from, o.valid_until, o.created_at)`;
const differences = () => (OLD ? sql(DIFF)[0][0] : '0');

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[total, waste, vehicle]] = sql(`select count(*), count(*) filter (where t.basis = 'ITEM_UNIT'), count(*) filter (where t.basis = 'VEHICLE_TYPE')
  from client_tariffs ct join tariffs t on t.id = ct.tariff_id`);
check('client_tariffs tiene las asignaciones de residuo y de vehículo', Number(total) > 0 && Number(waste) + Number(vehicle) === Number(total), `${total}: ${waste} residuo, ${vehicle} vehículo`);
check('Cada asignación está igual en la tabla única', differences() === '0', differences());

const [[clientId, wasteTariffId]] = sql(`select c.id, t.id from clients c cross join tariffs t
  where c.organization_id = '${ORG}' and c.deleted_at is null and t.organization_id = '${ORG}' and t.deleted_at is null
    and t.basis = 'ITEM_UNIT' and t.status = 'ACTIVA'
    and not exists (select 1 from client_tariffs ct where ct.client_id = c.id and ct.tariff_id = t.id)
  order by c.created_at, t.created_at limit 1`);
const assigned = await call(bioger, 'POST', `clients/${clientId}/tarifas-residuo`, {
  tarifaResiduoId: wasteTariffId,
  negotiatedValue: 4321,
  validFrom: '2026-12-01',
  validUntil: '2027-11-30',
});
const [[rowWaste]] = sql(`select coalesce((select negotiated_value || ' ' || valid_from || ' ' || valid_until from client_tariffs where client_id = '${clientId}' and tariff_id = '${wasteTariffId}'), 'ninguna')`);
check('BIOGER asigna una tarifa de residuo a un cliente y queda en client_tariffs', assigned.ok && rowWaste === '4321.00 2026-12-01 2027-11-30', `${assigned.status} ${rowWaste}`);

const listed = await call(bioger, 'GET', `clients/${clientId}/tarifas-residuo`);
const shown = (Array.isArray(listed.data) ? listed.data : []).find((a) => (a.tarifaResiduoId ?? a.tarifaResiduo?.id) === wasteTariffId);
check('La API la devuelve en las tarifas del cliente', listed.ok && Number(shown?.negotiatedValue) === 4321, `${listed.status} ${shown ? 'encontrada' : 'no está'}`);

const changed = await call(bioger, 'POST', `clients/${clientId}/tarifas-residuo`, { tarifaResiduoId: wasteTariffId, negotiatedValue: 5000 });
const [[rowChanged, copies]] = sql(`select max(coalesce(negotiated_value::text, '') || ' ' || coalesce(valid_from::text, 'sin')), count(*) from client_tariffs where client_id = '${clientId}' and tariff_id = '${wasteTariffId}'`);
check('Al asignarla otra vez cambia el valor, sin duplicar la fila', changed.ok && rowChanged === '5000.00 sin' && copies === '1', `${changed.status} ${rowChanged} ${copies} fila(s)`);

const removed = await call(bioger, 'DELETE', `clients/${clientId}/tarifas-residuo/${wasteTariffId}`);
const [[left]] = sql(`select count(*) from client_tariffs where client_id = '${clientId}' and tariff_id = '${wasteTariffId}'`);
check('Al quitarla desaparece de client_tariffs', removed.ok && left === '0', `${removed.status} ${left}`);

const [[vehicleClientId, vehicleTariffId]] = sql(`select c.id, t.id from clients c cross join tariffs t
  where c.organization_id = '${ORG}' and c.deleted_at is null and t.organization_id = '${ORG}' and t.deleted_at is null
    and t.basis = 'VEHICLE_TYPE' and t.status = 'ACTIVA'
    and not exists (select 1 from client_tariffs ct where ct.client_id = c.id and ct.tariff_id = t.id)
  order by c.created_at, t.created_at limit 1`);
const vehicleAssigned = await call(bioger, 'POST', `clients/${vehicleClientId}/tarifas-vehiculo`, { tarifaVehiculoId: vehicleTariffId, negotiatedValue: 99000 });
const [[rowVehicle]] = sql(`select coalesce((select negotiated_value::text from client_tariffs where client_id = '${vehicleClientId}' and tariff_id = '${vehicleTariffId}'), 'ninguna')`);
check('BIOGER asigna una tarifa de vehículo y queda en client_tariffs', vehicleAssigned.ok && rowVehicle === '99000.00', `${vehicleAssigned.status} ${rowVehicle}`);
const vehicleRemoved = await call(bioger, 'DELETE', `clients/${vehicleClientId}/tarifas-vehiculo/${vehicleTariffId}`);
const [[vehicleLeft]] = sql(`select count(*) from client_tariffs where client_id = '${vehicleClientId}' and tariff_id = '${vehicleTariffId}'`);
check('Al quitarla desaparece de client_tariffs', vehicleRemoved.ok && vehicleLeft === '0', `${vehicleRemoved.status} ${vehicleLeft}`);

check('Todo sigue igual después de los cambios', differences() === '0', differences());

const [[anyRow]] = sql(`select id from client_tariffs order by created_at limit 1`);
const orgError = sqlError(`update client_tariffs set organization_id = gen_random_uuid() where id = '${anyRow}'`);
check('Una asignación con organización distinta a la del cliente y la tarifa se rechaza', orgError.includes('deben ser de la organizacion'), orgError.trim().split('\n')[0]);
const duplicateError = sqlError(`insert into client_tariffs (organization_id, client_id, tariff_id, updated_at)
  select organization_id, client_id, tariff_id, now() from client_tariffs where id = '${anyRow}'`);
check('El mismo cliente no puede tener dos veces la misma tarifa', duplicateError.includes('client_tariffs_client_id_tariff_id_key'), duplicateError.trim().split('\n')[0]);

if (!OLD) {
  const [[tables]] = sql(`select (to_regclass('cliente_tarifa_residuo') is null and to_regclass('cliente_tarifa_vehiculo') is null)::text`);
  check('Las tablas viejas de tarifas de cliente ya no existen', tables === 'true', tables);
  const [[links, broken]] = sql(`select count(*), count(*) filter (where ct.id is null) from ${CLIENTE_TARIFA_VERSION} v
    left join client_tariffs ct on ct.id = coalesce(v.cliente_tarifa_residuo_id, v.cliente_tarifa_vehiculo_id)
    where coalesce(v.cliente_tarifa_residuo_id, v.cliente_tarifa_vehiculo_id) is not null`);
  check('El historial apunta a client_tariffs', Number(links) > 0 && broken === '0', `${links} versiones enlazadas, ${broken} sin asignación`);
  const [[historyTables]] = sql(`select (to_regclass('cliente_tarifa_version') is not null)::text`);
  if (historyTables === 'true') {
    const [[vehicleAssignment]] = sql(`select ct.id from client_tariffs ct join tariffs t on t.id = ct.tariff_id where t.basis = 'VEHICLE_TYPE' limit 1`);
    const basisError = sqlError(`update cliente_tarifa_version set cliente_tarifa_residuo_id = '${vehicleAssignment}'
      where id = (select id from cliente_tarifa_version where tipo = 'RESIDUO' limit 1)`);
    check('Una versión de residuo no puede apuntar a una asignación de vehículo', basisError.includes('no es ITEM_UNIT'), basisError.trim().split('\n')[0]);
  } else {
    const [[versionId, otherAssignment]] = sql(`select v.id, ct.id from client_tariff_versions v
      join client_tariffs ct on ct.tariff_id <> v.tariff_id where v.client_tariff_id is not null limit 1`);
    const assignmentError = sqlError(`update client_tariff_versions set client_tariff_id = '${otherAssignment}' where id = '${versionId}'`);
    check('Una versión no puede apuntar a la asignación de otra tarifa', assignmentError.includes('no es del mismo cliente y tarifa'), assignmentError.trim().split('\n')[0]);
  }
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
