import { login, call, sql, ORG, ADMIN } from './lib.mjs';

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

const [[oldColumns]] = sql(`select count(*) from information_schema.columns where table_name = 'orders'
  and column_name in ('vehicle_type_id', 'axle_configuration_id', 'manual_trips', 'trips_count', 'transport_tariff_id', 'vehicle_tariff_value', 'list_vehicle_tariff_value', 'transport_value')`);
check('orders ya no tiene columnas de transporte', oldColumns === '0', oldColumns);

const [[withTransport, missing]] = sql(`select count(*), count(*) filter (where t.order_id is null)
  from orders o left join order_transports t on t.order_id = o.id where o.requires_transport`);
check('Cada solicitud con transporte tiene su fila de transporte', Number(withTransport) > 0 && missing === '0', `${withTransport} con transporte, ${missing} sin fila`);

const [[itemTariff]] = sql(`select id from tariffs where basis = 'ITEM_UNIT' limit 1`);
const [[orderId, trips, value]] = sql(`select t.order_id, coalesce(t.trips_count::text, ''), coalesce(t.transport_value::text, '')
  from order_transports t join orders o on o.id = t.order_id
  where o.organization_id = '${ORG}' and o.deleted_at is null and t.transport_tariff_id is not null order by o.created_at limit 1`);
check('El transporte no acepta una tarifa por ítem', sqlFails(`update order_transports set transport_tariff_id = '${itemTariff}' where order_id = '${orderId}'`, 'VEHICLE_TYPE'));

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const detail = await call(bioger, 'GET', `waste-requests/${orderId}`);
check(
  'La API responde viajes y valor de transporte desde order_transports',
  detail.ok && String(detail.data.tripsCount ?? '') === trips && (value === '' ? detail.data.transportValue === null : Number(detail.data.transportValue) === Number(value)) && !('transport' in detail.data),
  `${detail.status} ${detail.data?.tripsCount} ${detail.data?.transportValue}`,
);
const [[noTransport]] = sql(`select o.id from orders o where o.organization_id = '${ORG}' and o.deleted_at is null and not exists (select 1 from order_transports t where t.order_id = o.id) limit 1`);
if (noTransport) {
  const empty = await call(bioger, 'GET', `waste-requests/${noTransport}`);
  check('Una solicitud sin transporte responde vacío', empty.ok && empty.data.tripsCount === null && empty.data.vehicleTypeId === null && empty.data.transportValue === null, String(empty.status));
}

const [[axleInUse]] = sql(`select t.axle_configuration_id from order_transports t join axle_configurations a on a.id = t.axle_configuration_id
  where a.organization_id = '${ORG}' and a.deleted_at is null
    and not exists (select 1 from vehicles v where v.axle_configuration_id = a.id and v.deleted_at is null) limit 1`);
if (axleInUse) {
  const removed = await call(bioger, 'DELETE', `axle-configurations/${axleInUse}`);
  const [[still]] = sql(`select count(*) from axle_configurations where id = '${axleInUse}' and deleted_at is null`);
  check('Una configuración de ejes usada solo por solicitudes no se borra', !removed.ok && still === '1', `${removed.status} ${removed.body?.message ?? ''}`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
