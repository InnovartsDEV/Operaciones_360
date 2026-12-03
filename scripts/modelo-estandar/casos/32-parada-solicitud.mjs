import { login, call, sql, ORG, ADMIN, day, TARIFA_RESIDUO, CLIENTE_TARIFA_RESIDUO } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const sqlFails = (query, expected) => {
  try {
    sql(query);
    return false;
  } catch (error) {
    return String(error.stderr ?? error.message).includes(expected);
  }
};

const [[oldGone, type]] = sql(`select
  (select count(*) from information_schema.columns where column_name = 'external_request_id'),
  (select data_type from information_schema.columns where table_name = 'trip_stops' and column_name = 'order_id')`);
check('external_request_id ya no existe y order_id es uuid', oldGone === '0' && type === 'uuid', `${oldGone} ${type}`);

const [[linked, otherOrg]] = sql(`select count(*), count(*) filter (where o.organization_id <> s.organization_id)
  from trip_stops s join orders o on o.id = s.order_id`);
check('Las paradas ligadas apuntan a solicitudes de su empresa', Number(linked) > 0 && otherOrg === '0', `${linked} ligadas, ${otherOrg} de otra empresa`);

const [[linkedId, orderId, linkedStatus]] = sql(`select s.id, s.order_id, s.status from trip_stops s join orders o on o.id = s.order_id
  where s.organization_id = '${ORG}' and s.source_type = 'AD_HOC' and not s.is_client_delivery and o.deleted_at is null
  order by (s.status in ('PROGRAMADO', 'CONFIRMADO')) desc, s.created_at limit 1`);
check('La base rechaza una solicitud inexistente', sqlFails(`update trip_stops set order_id = uuidv7(), request_sequence = null where id = '${linkedId}'`, 'trip_stops_order_id_fkey'));
check('La base no deja borrar una solicitud con paradas', sqlFails(`begin; delete from order_lines where order_id = '${orderId}'; delete from orders where id = '${orderId}'; rollback`, 'foreign key'));
check('No hay consecutivo de solicitud sin solicitud', sqlFails(`update trip_stops set order_id = null, request_sequence = 1 where id = '${linkedId}'`, 'trip_stops_request_sequence_check'));

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const [[vehicleId]] = sql(`select id from vehicles where plate = 'PRB101' and deleted_at is null`);
const [[clientId, wasteTypeId]] = sql(`select c.id, min(tr.waste_type_id::text) from clients c
  join ${CLIENTE_TARIFA_RESIDUO} ctr on ctr.client_id = c.id
  join ${TARIFA_RESIDUO} tr on tr.id = ctr.tarifa_residuo_id and tr.status = 'ACTIVA' and tr.deleted_at is null
  where c.deleted_at is null and c.is_active group by c.id order by count(*) desc limit 1`);
const manual = await call(bioger, 'POST', 'scheduled-services', {
  vehicleId,
  clientId,
  serviceDate: day(190),
  pickupTime: '08:00',
  label: 'Servicio sin solicitud',
  wasteTypeIds: [wasteTypeId],
});
check('Un servicio puntual nuevo queda sin solicitud', manual.ok && manual.data.externalRequestId === null, `${manual.status} ${JSON.stringify(manual.data?.externalRequestId ?? manual.body?.message ?? null)}`);
if (manual.ok) {
  const edited = await call(bioger, 'PATCH', `scheduled-services/${manual.data.id}`, { label: 'Servicio editado' });
  check('Se puede editar completo', edited.ok && edited.data.label === 'Servicio editado', String(edited.status));
  const removed = await call(bioger, 'DELETE', `scheduled-services/${manual.data.id}`);
  const [[left]] = sql(`select count(*) from trip_stops where id = '${manual.data.id}'`);
  check('Al cancelarlo se borra', removed.ok && left === '0', `${removed.status} ${left}`);
}

sql(`update trip_stops set status = 'PROGRAMADO' where id = '${linkedId}'`);
const locked = await call(bioger, 'PATCH', `scheduled-services/${linkedId}`, { label: 'No permitido' });
sql(`update trip_stops set status = '${linkedStatus}' where id = '${linkedId}'`);
check('Un servicio de una solicitud no deja cambiar sus datos', locked.status === 400, `${locked.status} ${locked.body?.message ?? ''}`);
const request = await call(bioger, 'GET', `waste-requests/${orderId}`);
check('La solicitud muestra su parada', request.ok && request.data.services?.some((s) => s.id === linkedId), String(request.status));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
