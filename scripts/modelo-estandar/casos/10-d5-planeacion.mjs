// Comprobación de D5.1 · planeación, contra la API real (puerto 3001).
// Crea, edita, excluye y borra una ruta fija por la API y revisa que cada dato quede en las tablas nuevas:
// route_templates, route_template_stops, route_template_stop_lines, route_template_crew_members y route_exceptions.
import { login, call, sql, ORG, ADMIN, day, TARIFA_RESIDUO, TARIFA_VEHICULO, CLIENTE_TARIFA_RESIDUO } from './lib.mjs';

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

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[oldGone]] = sql(`select count(*) from unnest(array['fixed_routes','fixed_route_stops','fixed_route_stop_waste_types','fixed_route_crew_members','route_exclusions','client_delivery_windows','client_delivery_window_wastes','waste_request_delivery_proposals','waste_request_delivery_proposal_trips','waste_request_delivery_proposal_trip_wastes']) t where to_regclass(t) is not null`);
check('Las 10 tablas viejas ya no existen', oldGone === '0', oldGone);

const [[vehicleId]] = sql(`select id from vehicles where plate = 'PRB101' and deleted_at is null`);
const [[driverId]] = sql(`select id from drivers where name = 'Conductor Prueba A' and deleted_at is null`);
const [[siteId]] = sql(`select id from locations where deleted_at is null and active and kind = 'FACILITY' order by code limit 1`);
const [[clientId, wastes]] = sql(`select c.id, string_agg(distinct tr.waste_type_id::text, ',') from clients c
  join ${CLIENTE_TARIFA_RESIDUO} ctr on ctr.client_id = c.id
  join ${TARIFA_RESIDUO} tr on tr.id = ctr.tarifa_residuo_id and tr.status = 'ACTIVA' and tr.deleted_at is null
  where c.deleted_at is null and c.is_active group by c.id order by count(*) desc limit 1`);
const wasteTypeIds = wastes.split(',');

const body = {
  vehicleId,
  driverId,
  disposalSiteId: siteId,
  name: 'Ruta prueba D5',
  weekdays: ['Sáb'],
  startDate: day(200),
  endDate: day(230),
  stops: [{ clientId, address: 'Calle D5 # 1-01', lat: 10.4, lng: -75.5, wasteTypeIds }],
  crew: [{ name: 'Ayudante D5', documentNumber: '1055555555', role: 'Ayudante' }],
};

const created = await call(bioger, 'POST', 'route-templates', body);
check('BIOGER crea una ruta fija', created.ok, created.ok ? created.data.id : JSON.stringify(created.body).slice(0, 300));
if (created.ok) {
  const routeId = created.data.id;
  const [[inTemplates]] = sql(`select count(*) from route_templates where id = '${routeId}' and name = 'Ruta prueba D5'`);
  check('La ruta queda en route_templates', inTemplates === '1', inTemplates);
  const [[stopId, stopClient, position]] = sql(`select id, client_id, position from route_template_stops where route_template_id = '${routeId}'`);
  check('La parada queda en route_template_stops con su cliente', stopClient === clientId && position !== undefined, `${stopClient} pos ${position}`);
  const [[lines]] = sql(`select count(*) from route_template_stop_lines where route_template_stop_id = '${stopId}' and item_type_id = any('{${wasteTypeIds.join(',')}}'::uuid[])`);
  check('Cada residuo de la parada queda en route_template_stop_lines', lines === String(wasteTypeIds.length), `${lines}/${wasteTypeIds.length}`);
  const [[crew]] = sql(`select count(*) from route_template_crew_members where route_template_id = '${routeId}'`);
  check('La tripulación queda en route_template_crew_members', crew === '1', crew);

  const read = await call(bioger, 'GET', `route-templates/${routeId}`);
  check('La API devuelve la ruta con su parada y residuos', read.ok && read.data.stops?.length === 1 && read.data.stops[0].clientId === clientId, JSON.stringify(read.data?.stops?.map((s) => s.clientId?.slice(-4))));

  const search = await call(bioger, 'GET', `route-templates?search=${encodeURIComponent('Ruta prueba D5')}`);
  const found = (search.data?.items ?? search.data ?? []).some?.((r) => r.id === routeId);
  check('La búsqueda de rutas (SQL directo) la encuentra', search.ok && found, String(search.status));
  const byClient = await call(bioger, 'GET', `route-templates?search=${clientId}`);
  check('La búsqueda por cliente de la parada responde', byClient.ok, String(byClient.status));

  const edited = await call(bioger, 'PATCH', `route-templates/${routeId}`, { ...body, name: 'Ruta prueba D5 editada' });
  const [[name]] = sql(`select name from route_templates where id = '${routeId}'`);
  check('Editar la ruta actualiza route_templates', edited.ok && name === 'Ruta prueba D5 editada', `${edited.status} ${name} ${edited.ok ? '' : JSON.stringify(edited.body).slice(0, 200)}`);

  let saturday = 200;
  while (new Date(`${day(saturday)}T00:00:00Z`).getUTCDay() !== 6) saturday++;
  const [[stopNow]] = sql(`select id from route_template_stops where route_template_id = '${routeId}' limit 1`);
  const excluded = await call(bioger, 'POST', 'schedule/exclude', { fixedRouteStopId: stopNow, date: day(saturday), reason: 'Prueba D5' });
  const [[exceptions]] = sql(`select count(*) from route_exceptions where route_template_stop_id = '${stopNow}' and reason = 'Prueba D5'`);
  check('Excluir una fecha la deja en route_exceptions', excluded.ok && exceptions === '1', `${excluded.status} ${exceptions} ${excluded.ok ? '' : JSON.stringify(excluded.body).slice(0, 200)}`);

  const removed = await call(bioger, 'DELETE', `route-templates/${routeId}`);
  const [[deleted]] = sql(`select (deleted_at is not null) from route_templates where id = '${routeId}'`);
  check('BIOGER borra la ruta de prueba', removed.ok && deleted === 't', `${removed.status} ${deleted}`);
}

// --- Llaves foráneas nuevas (H9) -------------------------------------------------------
const [[anyStop]] = sql(`select id from route_template_stops limit 1`);
check('Una parada con un cliente que no existe se rechaza', sqlFails(`update route_template_stops set client_id = gen_random_uuid() where id = '${anyStop}'`));
check('Una línea de ruta con una unidad de medida que no existe se rechaza', sqlFails(`update route_template_stop_lines set measurement_unit_id = gen_random_uuid() where id = (select id from route_template_stop_lines limit 1)`));
check('Una ventana de recepción con un pedido que no existe se rechaza', sqlFails(`update receiving_windows set order_id = gen_random_uuid() where id = (select id from receiving_windows limit 1)`));
check('Una línea de propuesta con una unidad de medida que no existe se rechaza', sqlFails(`update schedule_proposal_item_lines set measurement_unit_id = gen_random_uuid() where id = (select id from schedule_proposal_item_lines limit 1)`));
check('Una ruta con un pedido de referencia que no existe se rechaza', sqlFails(`update route_templates set reference_order_id = gen_random_uuid() where id = (select id from route_templates limit 1)`));

const [[pending]] = sql(`select count(*) from pg_indexes where tablename = 'schedule_proposals' and indexname like 'schedule_proposals_pending_%'`);
check('Las 4 reglas de "una sola propuesta pendiente" siguen en su lugar', pending === '4', pending);

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
