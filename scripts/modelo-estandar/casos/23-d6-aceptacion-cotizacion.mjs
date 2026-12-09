// Comprobación de D6.3b · aceptación de una cotización desde el portal, de punta a punta.
// Llegar a COTIZADA exige el motor de plantillas, que no corre aquí: en la base de pruebas se pone por SQL una
// solicitud del cliente del portal en COTIZADA con valores negociados, y el cliente la acepta por la API real.
// Se revisa que las tarifas negociadas queden en client_tariffs y que la generación y el historial se registren.
// Escribe out/caso23-<etiqueta>.json para comparar antes y después del cambio de código (correr sobre base recién
// restaurada).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { login, call, sql, ROOT, ORG, ADMIN, CLIENTE_TARIFA_GENERACION, CLIENTE_TARIFA_VERSION } from './lib.mjs';

const label = process.argv[2] ?? 'actual';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const PORTAL = { email: 'qa+portal-garcia@bioger.test', password: 'Estandar#2026x' };
const [[orderId, clientId, lineTariffId, vehicleTariffId, listValue, listVehicle]] = sql(`select o.id, o.client_id, l.tariff_id, t.transport_tariff_id, l.list_tariff_value, t.list_vehicle_tariff_value
  from orders o join order_lines l on l.order_id = o.id join order_transports t on t.order_id = o.id
  join client_portal_accounts a on a.client_id = o.client_id join users u on u.id = a.user_id
  where u.email = '${PORTAL.email}' and o.organization_id = '${ORG}' and o.deleted_at is null and o.status = 'PENDIENTE_COTIZACION'
    and o.requires_transport and t.transport_tariff_id is not null and l.tariff_id is not null
    and (select count(*) from order_lines x where x.order_id = o.id) = 1
  order by o.folio limit 1`);
const negotiated = (Number(listValue) + 25).toFixed(2);
const negotiatedVehicle = (Number(listVehicle) + 1000).toFixed(2);
sql(`update order_lines set tariff_value = ${negotiated} where order_id = '${orderId}'`);
sql(`update order_transports set vehicle_tariff_value = ${negotiatedVehicle} where order_id = '${orderId}'`);
sql(`insert into order_quotes (order_id, value, updated_at) values ('${orderId}', ${negotiatedVehicle}, now())
  on conflict (order_id) do update set value = excluded.value, responded_at = null, updated_at = now()`);
sql(`update orders set status = 'COTIZADA', status_changed_at = now() where id = '${orderId}'`);

const portal = await login(PORTAL.email, PORTAL.password);
const accepted = await call(portal, 'POST', `customer-portal/waste-requests/${orderId}/respond`, { decision: 'ACEPTADA_CLIENTE' });
check('El cliente acepta la cotización desde el portal', accepted.ok, accepted.ok ? accepted.data.status : JSON.stringify(accepted.body).slice(0, 300));

const [[status]] = sql(`select status from orders where id = '${orderId}'`);
check('La solicitud queda programada', status === 'PROGRAMADA', status);

const assignment = (tariffId) => sql(`select ct.id, coalesce(ct.negotiated_value::text, 'lista'), coalesce(ct.valid_from::text, 'sin'), coalesce(ct.valid_until::text, 'sin')
  from client_tariffs ct where ct.client_id = '${clientId}' and ct.tariff_id = '${tariffId}'`)[0] ?? [];
const [wasteRowId, wasteValue, wasteFrom, wasteUntil] = assignment(lineTariffId);
check('La tarifa de residuo negociada queda en client_tariffs', wasteValue === negotiated && wasteUntil === 'sin', `${wasteValue} desde ${wasteFrom}`);
const [vehicleRowId, vehicleValue, vehicleFrom, vehicleUntil] = assignment(vehicleTariffId);
check('La tarifa de vehículo negociada queda en client_tariffs', vehicleValue === negotiatedVehicle && vehicleUntil === 'sin', `${vehicleValue} desde ${vehicleFrom}`);

const [[generationStatus, pendientes, source] = []] = sql(`select status, pendientes::text, source from ${CLIENTE_TARIFA_GENERACION} x where waste_request_id = '${orderId}'`);
check('Se registra la generación de tarifas del cliente', !!generationStatus, `${generationStatus} ${pendientes}`);

const versions = sql(`select v.tipo, coalesce(v.valor_lista::text, '-'), coalesce(v.valor_negociado::text, '-'), v.valor_acordado,
    (v.cliente_tarifa_residuo_id is not distinct from ${wasteRowId ? `'${wasteRowId}'::uuid` : 'null'})::text,
    (v.cliente_tarifa_vehiculo_id is not distinct from ${vehicleRowId ? `'${vehicleRowId}'::uuid` : 'null'})::text
  from ${CLIENTE_TARIFA_VERSION} v join ${CLIENTE_TARIFA_GENERACION} g on g.id = v.generacion_id
  where g.waste_request_id = '${orderId}' order by v.tipo`);
const linked = versions.every(([tipo, , , , waste, vehicle]) => (tipo === 'RESIDUO' ? waste === 'true' : vehicle === 'true'));
check('Cada versión del historial apunta a la asignación del cliente', versions.length === 2 && linked, versions.map((v) => `${v[0]} ${v[3]} ${v[4]}/${v[5]}`).join(', '));

const [[audits]] = sql(`select count(*) from audit_logs where action = 'clientTariff.negotiatedFromQuote' and entity_id in ('${lineTariffId}', '${vehicleTariffId}') and created_at > now() - interval '5 minutes'`);
check('La auditoría registra las dos tarifas negociadas', audits === '2', audits);

const [[open, closedBadly]] = sql(`select
    (select count(*) from ${CLIENTE_TARIFA_VERSION} v where v.client_id = '${clientId}' and v.superseded_at is null
      and coalesce(v.tarifa_residuo_id, v.tarifa_vehiculo_id) in ('${lineTariffId}', '${vehicleTariffId}')),
    (select count(*) from ${CLIENTE_TARIFA_VERSION} old join ${CLIENTE_TARIFA_VERSION} new on new.id = old.superseded_by_id
      where old.client_id = '${clientId}' and old.valid_until <> new.valid_from - 1)`);
check('Cada tarifa del cliente queda con una sola versión vigente y las anteriores cerradas el día antes', open === '2' && closedBadly === '0', `${open} vigentes, ${closedBadly} mal cerradas`);

const detail = await call(portal, 'GET', `customer-portal/waste-requests/${orderId}`);
const tariffs = await call(portal, 'GET', `customer-portal/organizations/${ORG}/catalogs`);
const fingerprint = {
  accepted: { status: accepted.status, requestStatus: accepted.data?.status },
  status,
  waste: { value: wasteValue, from: wasteFrom === 'sin' ? 'sin' : 'fecha', until: wasteUntil },
  vehicle: { value: vehicleValue, from: vehicleFrom === 'sin' ? 'sin' : 'fecha', until: vehicleUntil },
  generation: { status: generationStatus, pendientes, source },
  versions: versions.map(([tipo, lista, negociado, acordado, waste, vehicle]) => ({ tipo, lista, negociado, acordado, waste, vehicle })),
  audits,
  detail: { status: detail.status, data: detail.data },
  catalogs: { status: tariffs.status },
};
const file = join(ROOT, 'scripts', 'modelo-estandar', 'out', `caso23-${label}.json`);
writeFileSync(file, JSON.stringify(fingerprint, null, 1) + '\n');
console.log(`huella en ${file}`);

if (process.argv[3] !== 'sin-auditoria') {
  const admin = await login(ADMIN.email, ADMIN.password, ORG);
  const lastAudit = (action, id) => sql(`select coalesce((select metadata::text from audit_logs where action = '${action}' and entity_id = '${id}'
    order by created_at desc limit 1), '{}')`)[0][0];
  const saved = sql(`select id, value, annual_increase_percent, coalesce(value_updated_at::text, 'null'), updated_at, status from tariffs where id in ('${lineTariffId}', '${vehicleTariffId}')`);
  const [[wasteValue]] = sql(`select value from tariffs where id = '${lineTariffId}'`);
  const edited = await call(admin, 'PATCH', `tariffs/items/${lineTariffId}`, { value: Number(wasteValue) + 1 });
  const wasteAudit = JSON.parse(lastAudit('tarifaresiduo.updated', lineTariffId));
  check('La auditoría guarda de cuánto a cuánto cambió una tarifa de residuo', edited.ok && wasteAudit.changes?.value?.from === Number(wasteValue) && wasteAudit.changes?.value?.to === Number(wasteValue) + 1, JSON.stringify(wasteAudit).slice(0, 160));
  const [[vehicleValue]] = sql(`select value from tariffs where id = '${vehicleTariffId}'`);
  const vehicleEdited = await call(admin, 'PATCH', `tariffs/vehicles/${vehicleTariffId}`, { value: Number(vehicleValue) + 1 });
  const vehicleAudit = JSON.parse(lastAudit('tarifavehiculo.updated', vehicleTariffId));
  check('La auditoría guarda de cuánto a cuánto cambió una tarifa de vehículo', vehicleEdited.ok && vehicleAudit.changes?.value?.to === Number(vehicleValue) + 1, JSON.stringify(vehicleAudit).slice(0, 160));

  if (process.argv[4] !== 'sin-h15') {
    const kept = sql(`select t.id, t.annual_increase_percent, s.annual_increase_percent from tariffs t
      join (values ${saved.map(([id, , increase]) => `('${id}'::uuid, ${increase})`).join(', ')}) s(id, annual_increase_percent) on s.id = t.id`);
    check('Editar solo el valor no cambia el incremento anual (H15)', kept.length === 2 && kept.every(([, now, before]) => now === before), kept.map(([, now, before]) => `${before} → ${now}`).join(', '));
    const inactive = await call(admin, 'PATCH', `tariffs/vehicles/${vehicleTariffId}/status`, { status: 'INACTIVA' });
    const editedInactive = await call(admin, 'PATCH', `tariffs/vehicles/${vehicleTariffId}`, { value: Number(vehicleValue) + 2 });
    const [[statusAfter]] = sql(`select status from tariffs where id = '${vehicleTariffId}'`);
    check('Editar una tarifa inactiva no la reactiva (H15)', inactive.ok && editedInactive.ok && statusAfter === 'INACTIVA', `${editedInactive.status} ${statusAfter}`);
    await call(admin, 'PATCH', `tariffs/vehicles/${vehicleTariffId}/status`, { status: 'ACTIVA' });
  }
  for (const [id, value, increase, valueUpdatedAt, updatedAt, status] of saved) {
    sql(`update tariffs set value = ${value}, annual_increase_percent = ${increase}, status = '${status}',
      value_updated_at = ${valueUpdatedAt === 'null' ? 'null' : `'${valueUpdatedAt}'`}, updated_at = '${updatedAt}' where id = '${id}'`);
  }
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
