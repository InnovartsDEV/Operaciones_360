// Comprobación de D5.5b · direcciones de recolección como sedes del cliente (locations CLIENT_SITE).
// Revisa el amarre de pedidos y paradas de ruta fija, que las sedes no aparezcan entre las celdas de la
// API real (puerto 3001) y prueba en la base cómo se crean y reutilizan las sedes.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const siteOf = (orderId) => sql(`select coalesce(pickup_location_id::text, 'ninguna') from orders where id = '${orderId}'`)[0][0];
const sites = () => sql(`select count(*) from locations where kind = 'CLIENT_SITE'`)[0][0];

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[withAddress, linked, wrongOrder]] = sql(`select
  (select count(*) from orders where btrim(coalesce(pickup_address, '')) <> ''),
  (select count(*) from orders where pickup_location_id is not null),
  (select count(*) from orders o join locations l on l.id = o.pickup_location_id
     where l.kind <> 'CLIENT_SITE' or l.client_id <> o.client_id or l.organization_id <> o.organization_id
       or locations_norm(l.address) <> locations_norm(o.pickup_address))`);
check('Cada pedido con dirección apunta a una sede de su cliente con esa dirección', withAddress === linked && wrongOrder === '0', `${withAddress} con dirección, ${linked} amarrados, ${wrongOrder} mal`);

const [[stops, stopsLinked, wrongStop]] = sql(`select
  (select count(*) from route_template_stops where btrim(coalesce(address, '')) <> ''),
  (select count(*) from route_template_stops where location_id is not null),
  (select count(*) from route_template_stops s join locations l on l.id = s.location_id where l.client_id <> s.client_id)`);
check('Cada parada de ruta fija con dirección apunta a una sede de su cliente', stops === stopsLinked && wrongStop === '0', `${stops} con dirección, ${stopsLinked} amarradas, ${wrongStop} mal`);

const [[dupes]] = sql(`select count(*) from (select client_id, locations_norm(address), locations_norm(city), locations_norm(department)
  from locations where kind = 'CLIENT_SITE' and deleted_at is null group by 1, 2, 3, 4 having count(*) > 1) x`);
check('No hay sedes repetidas por cliente y dirección', dupes === '0', dupes);

const cells = await call(bioger, 'GET', 'disposal-sites');
const list = Array.isArray(cells.data) ? cells.data : (cells.data?.items ?? cells.data?.data ?? []);
const clientSiteIds = new Set(sql(`select id from locations where kind = 'CLIENT_SITE'`).map(([id]) => id));
check('Las celdas de disposición no muestran sedes de clientes', cells.ok && list.length > 0 && list.every((c) => !clientSiteIds.has(c.id)), `${cells.status} ${list.length} celdas`);

const [[orderId, clientId, address, city, dept]] = sql(`select id, client_id, pickup_address, coalesce(pickup_city, ''), coalesce(pickup_department, '') from orders where pickup_location_id is not null and organization_id = '${ORG}' and deleted_at is null order by created_at limit 1`);
const original = siteOf(orderId);
const detail = await call(bioger, 'GET', `waste-requests/${orderId}`);
check('El pedido responde sin campos nuevos', detail.ok && !('pickupLocationId' in (detail.data ?? {})), String(detail.status));

const before = sites();
sql(`update orders set pickup_address = 'Calle Prueba D5.5b # 1-01' where id = '${orderId}'`);
const moved = siteOf(orderId);
check('Si cambia la dirección del pedido, se crea una sede nueva y se amarra', moved !== original && moved !== 'ninguna' && sites() === String(Number(before) + 1), `${moved.slice(-4)} sedes ${before}→${sites()}`);

sql(`update orders set pickup_address = '  ${address.toUpperCase().replace(/ /g, '   ')}  ' where id = '${orderId}'`);
check('La misma dirección con otras mayúsculas o espacios reutiliza la sede original', siteOf(orderId) === original, siteOf(orderId).slice(-4));
sql(`update orders set pickup_address = $$${address}$$ where id = '${orderId}'`);

const [[otherOrder]] = sql(`select id from orders where client_id = '${clientId}' and id <> '${orderId}' order by created_at limit 1`);
if (otherOrder) {
  sql(`update orders set pickup_address = $$${address}$$, pickup_city = ${city ? `$$${city}$$` : 'null'}, pickup_department = ${dept ? `$$${dept}$$` : 'null'} where id = '${otherOrder}'`);
  check('Otro pedido del mismo cliente con la misma dirección usa la misma sede', siteOf(otherOrder) === original, siteOf(otherOrder).slice(-4));
}

const [[someFacility]] = sql(`select id from locations where kind = 'FACILITY' limit 1`);
sql(`update orders set pickup_location_id = '${someFacility}' where id = '${orderId}'`);
check('Una sede puesta a mano la corrige la base', siteOf(orderId) === original, siteOf(orderId).slice(-4));

sql(`update orders set pickup_address = '   ' where id = '${orderId}'`);
check('Un pedido sin dirección queda sin sede', siteOf(orderId) === 'ninguna', siteOf(orderId));
sql(`update orders set pickup_address = $$${address}$$ where id = '${orderId}'`);

const [[stopId, stopAddress, stopSite]] = sql(`select id, address, location_id from route_template_stops where location_id is not null limit 1`);
sql(`update route_template_stops set address = 'Calle Ruta D5.5b # 2-02' where id = '${stopId}'`);
const [[newStopSite]] = sql(`select location_id from route_template_stops where id = '${stopId}'`);
sql(`update route_template_stops set address = $$${stopAddress}$$ where id = '${stopId}'`);
const [[backStopSite]] = sql(`select location_id from route_template_stops where id = '${stopId}'`);
check('La parada de ruta fija sigue su dirección y vuelve a su sede', newStopSite !== stopSite && backStopSite === stopSite, `${newStopSite.slice(-4)} / ${backStopSite.slice(-4)}`);

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
