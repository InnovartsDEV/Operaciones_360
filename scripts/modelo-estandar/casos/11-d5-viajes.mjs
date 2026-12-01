// Comprobación de D5.2 · viajes y paradas, contra la API real (puerto 3001).
// Crea y mueve servicios por la API y revisa que cada parada quede en su viaje (vehículo + día),
// que el viaje se reutilice, y que se borre solo cuando se queda sin paradas.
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

const [[oldGone]] = sql(`select count(*) from unnest(array['scheduled_services','scheduled_service_results','scheduled_service_result_photos','scheduled_service_crew_members']) t where to_regclass(t) is not null`);
check('Las 4 tablas viejas ya no existen', oldGone === '0', oldGone);

const [[noTrip, wrongTrip, emptyTrips]] = sql(`select
  (select count(*) from trip_stops where trip_id is null),
  (select count(*) from trip_stops s join trips t on t.id = s.trip_id where t.vehicle_id <> s.vehicle_id or s.service_date not between t.start_date and coalesce(t.end_date, t.start_date)),
  (select count(*) from trips t where not exists (select 1 from trip_stops s where s.trip_id = t.id) and not exists (select 1 from weighings w where w.trip_id = t.id) and not exists (select 1 from vehicle_departures d where d.trip_id = t.id) and not exists (select 1 from route_template_runs r where r.trip_id = t.id) and not exists (select 1 from trip_positions p where p.trip_id = t.id))`);
check('Cada parada está en el viaje de su vehículo y su día', noTrip === '0' && wrongTrip === '0', `${noTrip} sin viaje, ${wrongTrip} en otro viaje`);
check('No hay viajes vacíos (sin paradas, pesajes, salidas, inicios de ruta ni posiciones)', emptyTrips === '0', emptyTrips);

const [[trips, pairs]] = sql(`select (select count(*) from trips), (select count(*) from (select vehicle_id, service_date from trip_stops union select vehicle_id, service_date from weighings union select vehicle_id, service_date from vehicle_departures union select vehicle_id, service_date from route_template_runs) x)`);
check('Hay un viaje por vehículo y día', trips === pairs, `${trips} viajes, ${pairs} vehículo-día`);

const [[badKind, badSource]] = sql(`select
  (select count(*) from trip_stops where kind <> case when is_client_delivery then 'DELIVERY'::"TripStopKind" else 'PICKUP'::"TripStopKind" end),
  (select count(*) from trips t join trip_stops s on s.trip_id = t.id where t.source <> case when s.is_client_delivery then 'CLIENT_ARRIVAL'::"TripSource" else 'FLEET'::"TripSource" end)`);
check('Las entregas de cliente son paradas DELIVERY en viajes CLIENT_ARRIVAL', badKind === '0' && badSource === '0', `${badKind} ${badSource}`);

const [[vehicleId]] = sql(`select id from vehicles where plate = 'PRB101' and deleted_at is null`);
const [[clientId, wastes]] = sql(`select c.id, string_agg(distinct tr.waste_type_id::text, ',') from clients c
  join ${CLIENTE_TARIFA_RESIDUO} ctr on ctr.client_id = c.id
  join ${TARIFA_RESIDUO} tr on tr.id = ctr.tarifa_residuo_id and tr.status = 'ACTIVA' and tr.deleted_at is null
  where c.deleted_at is null and c.is_active group by c.id order by count(*) desc limit 1`);
const firstDay = day(150);
const secondDay = day(151);
const body = (label, pickupTime) => ({
  vehicleId,
  clientId,
  serviceDate: firstDay,
  pickupTime,
  label,
  wasteTypeIds: wastes.split(',').slice(0, 1),
});
const tripsOf = (date) => sql(`select id from trips where vehicle_id = '${vehicleId}' and start_date = '${date}'`).map(([id]) => id);

const a = await call(bioger, 'POST', 'scheduled-services', body('Servicio D5.2 A', '08:00'));
check('BIOGER crea un servicio', a.ok, a.ok ? a.data.id : JSON.stringify(a.body).slice(0, 300));
const b = await call(bioger, 'POST', 'scheduled-services', body('Servicio D5.2 B', '10:00'));
check('BIOGER crea otro servicio para el mismo vehículo y día', b.ok, b.ok ? b.data.id : JSON.stringify(b.body).slice(0, 300));
if (a.ok && b.ok) {
  const [[tripA, kindA]] = sql(`select trip_id, kind from trip_stops where id = '${a.data.id}'`);
  const [[tripB]] = sql(`select trip_id from trip_stops where id = '${b.data.id}'`);
  check('El primer servicio crea su viaje', tripsOf(firstDay).length === 1 && tripA === tripsOf(firstDay)[0] && kindA === 'PICKUP', `${tripA} ${kindA}`);
  check('El segundo servicio usa el mismo viaje', tripB === tripA, `${tripB}`);

  const movedA = await call(bioger, 'PATCH', `scheduled-services/${a.data.id}`, { serviceDate: secondDay });
  const [[tripA2]] = sql(`select trip_id from trip_stops where id = '${a.data.id}'`);
  check('Mover un servicio de día lo pasa al viaje de ese día', movedA.ok && tripA2 !== tripA && tripsOf(secondDay)[0] === tripA2, `${movedA.status} ${movedA.ok ? '' : JSON.stringify(movedA.body).slice(0, 200)}`);
  check('El viaje de origen sigue porque le queda una parada', tripsOf(firstDay).length === 1, String(tripsOf(firstDay).length));
  const [[dateFrom = '']] = sql(`select coalesce(metadata->'changes'->'serviceDate'->>'from', '') from audit_logs where entity_type = 'ScheduledService' and entity_id = '${a.data.id}' and action like '%updated' order by created_at desc limit 1`);
  check('La auditoría registra el cambio de día del servicio', dateFrom.startsWith(firstDay), dateFrom || 'sin cambios registrados');

  const movedB = await call(bioger, 'PATCH', `scheduled-services/${b.data.id}`, { serviceDate: secondDay });
  const [[tripB2]] = sql(`select trip_id from trip_stops where id = '${b.data.id}'`);
  check('El segundo servicio llega al mismo viaje del nuevo día', movedB.ok && tripB2 === tripA2, `${movedB.status}`);
  check('El viaje que se quedó sin paradas se borra', tripsOf(firstDay).length === 0, String(tripsOf(firstDay).length));

  const ca = await call(bioger, 'DELETE', `scheduled-services/${a.data.id}`);
  const cb = await call(bioger, 'DELETE', `scheduled-services/${b.data.id}`);
  const [[left]] = sql(`select count(*) from trip_stops where id in ('${a.data.id}', '${b.data.id}')`);
  const remaining = tripsOf(secondDay).length;
  check('Cancelar los servicios de prueba responde bien', ca.ok && cb.ok, `${ca.status} ${cb.status}`);
  check('El viaje sigue mientras tenga paradas (canceladas o no) y se borra si ya no tiene', left === '0' ? remaining === 0 : remaining === 1, `${left} paradas, ${remaining} viajes`);
}

const thirdDay = day(152);
const parallel = await Promise.all(
  ['07:00', '09:00', '11:00'].map((time) =>
    call(bioger, 'POST', 'scheduled-services', { ...body(`Servicio D5.2 paralelo ${time}`, time), serviceDate: thirdDay }),
  ),
);
const created = parallel.filter((r) => r.ok).map((r) => r.data.id);
const [[parallelTrips]] = sql(`select count(distinct trip_id) from trip_stops where id = any('{${created.join(',')}}'::uuid[])`);
check('Tres servicios creados a la vez para el mismo vehículo y día quedan en un solo viaje', created.length === 3 && parallelTrips === '1' && tripsOf(thirdDay).length === 1, `${created.length} creados, ${parallelTrips} viajes`);
for (const id of created) await call(bioger, 'DELETE', `scheduled-services/${id}`);
check('Al borrarlos, su viaje también se borra', tripsOf(thirdDay).length === 0, String(tripsOf(thirdDay).length));

// --- Reglas nuevas en la base ------------------------------------------------------------
const [[anyStop]] = sql(`select id from trip_stops limit 1`);
check('Una parada sin viaje se rechaza', sqlFails(`update trip_stops set trip_id = null where id = '${anyStop}'`));
check('Una parada con un vehículo que no existe se rechaza', sqlFails(`update trip_stops set vehicle_id = gen_random_uuid() where id = '${anyStop}'`));
check('Una parada con un cliente que no existe se rechaza', sqlFails(`update trip_stops set client_id = gen_random_uuid() where id = '${anyStop}'`));
check('Un viaje que termina antes de empezar se rechaza', sqlFails(`update trips set end_date = start_date - 1 where id = (select id from trips limit 1)`));
const [[evidences, photos]] = sql(`select count(*), count(*) filter (where kind = 'PHOTO') from stop_evidences`);
check('Las fotos de antes quedan como evidencias PHOTO', evidences === photos && evidences !== '0', `${photos}/${evidences}`);

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
