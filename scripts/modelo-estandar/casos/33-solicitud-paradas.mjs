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

const [[oldColumns]] = sql(`select count(*) from information_schema.columns where table_name = 'orders' and column_name like 'pickup%'`);
check('orders ya no tiene columnas de recogida', oldColumns === '0', oldColumns);

const [[withTransport, missing, repeated]] = sql(`select
  (select count(*) from orders where requires_transport),
  (select count(*) from orders o where requires_transport and not exists (select 1 from order_stops s where s.order_id = o.id and s.kind = 'PICKUP')),
  (select count(*) from (select order_id from order_stops where kind = 'PICKUP' group by 1 having count(*) > 1) x)`);
check('Cada solicitud con transporte tiene una recogida', Number(withTransport) > 0 && missing === '0' && repeated === '0', `${withTransport} con transporte, ${missing} sin recogida, ${repeated} repetidas`);

const [[stopId, orderId, clientId]] = sql(`select s.id, o.id, o.client_id from order_stops s join orders o on o.id = s.order_id
  where s.kind = 'PICKUP' and s.location_id is not null and o.organization_id = '${ORG}' and o.deleted_at is null order by o.created_at limit 1`);
check('La base rechaza dos paradas en la misma posición', sqlFails(`insert into order_stops (order_id, position, kind, updated_at) values ('${orderId}', 1, 'DELIVERY', now())`, 'order_stops_order_id_position_key'));
check('La base rechaza media coordenada', sqlFails(`update order_stops set lat = 4.6, lng = null where id = '${stopId}'`, 'order_stops_coordinates_check'));
check('La base rechaza una parada de descarga en una solicitud', sqlFails(`update order_stops set kind = 'UNLOAD' where id = '${stopId}'`, 'order_stops_kind_check'));

const [[otherClient]] = sql(`select id from clients where organization_id = '${ORG}' and id <> '${clientId}' and deleted_at is null limit 1`);
const siteClient = () => sql(`select l.client_id, l.id from order_stops s join locations l on l.id = s.location_id where s.id = '${stopId}'`)[0];
const [, originalSite] = siteClient();
sql(`update orders set client_id = '${otherClient}' where id = '${orderId}'`);
const [movedClient] = siteClient();
sql(`update orders set client_id = '${clientId}' where id = '${orderId}'`);
const [, backSite] = siteClient();
check('Si cambia el cliente, la recogida pasa a una sede del nuevo cliente y vuelve', movedClient === otherClient && backSite === originalSite, `${movedClient === otherClient} ${backSite === originalSite}`);

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const [[address, city, weekdays]] = sql(`select address, coalesce(city, ''), cardinality(weekdays) from order_stops where id = '${stopId}'`);
const detail = await call(bioger, 'GET', `waste-requests/${orderId}`);
check('La API responde la recogida con los mismos campos', detail.ok && detail.data.pickupAddress === address && (detail.data.pickupCity ?? '') === city && detail.data.pickupWeekdays.length === Number(weekdays) && !('stops' in detail.data), `${detail.status} ${detail.data?.pickupAddress}`);
const [[noStop]] = sql(`select o.id from orders o where o.organization_id = '${ORG}' and o.deleted_at is null and not exists (select 1 from order_stops s where s.order_id = o.id) limit 1`);
if (noStop) {
  const empty = await call(bioger, 'GET', `waste-requests/${noStop}`);
  check('Una solicitud sin recogida responde vacío', empty.ok && empty.data.pickupAddress === null && empty.data.pickupWeekdays.length === 0, String(empty.status));
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
