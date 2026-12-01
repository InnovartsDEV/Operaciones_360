// Comprobación de D5.5a · salidas e inicios de ruta colgados del viaje, y posiciones del viaje.
// El conductor A marca la salida de PRB101 por la API real (puerto 3001); el resto prueba los triggers en la base.
import { login, call, sql, ADMIN, day } from './lib.mjs';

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
const tripOf = (vehicleId, date) => sql(`select coalesce((select id::text from trips where vehicle_id = '${vehicleId}' and start_date = '${date}' and end_date is null), 'ninguno')`)[0][0];

const [[oldGone, positions]] = sql(`select (to_regclass('route_departures') is null)::text, (select count(*) from trip_positions)`);
check('route_departures pasó a route_template_runs y trip_positions existe vacía', oldGone === 'true' && positions === '0', `${oldGone} ${positions}`);

const [[deps, runs, wrong]] = sql(`select
  (select count(*) from vehicle_departures),
  (select count(*) from route_template_runs),
  (select count(*) from (
     select d.trip_id, d.vehicle_id, d.service_date from vehicle_departures d
     union all select r.trip_id, r.vehicle_id, r.service_date from route_template_runs r) x
   left join trips t on t.id = x.trip_id
   where t.id is null or t.vehicle_id <> x.vehicle_id or t.start_date <> x.service_date)`);
check('Cada salida e inicio de ruta está en el viaje de su vehículo y día', wrong === '0', `${deps} salidas, ${runs} inicios de ruta, ${wrong} mal`);

const [[vehicleId, orgId, driverId]] = sql(`select v.id, v.organization_id, a.driver_id from vehicles v
  join vehicle_assignments a on a.vehicle_id = v.id
  join drivers d on d.id = a.driver_id and d.email = 'conductor.a@local.test'
  where v.plate = 'PRB101' and v.deleted_at is null limit 1`);
const today = day(0);
const driver = await login('conductor.a@local.test', ADMIN.password);
const already = sql(`select count(*) from vehicle_departures where vehicle_id = '${vehicleId}' and service_date = '${today}'`)[0][0];
const departure = await call(driver, 'POST', `driver-portal/vehicle/${vehicleId}/departure`, {
  checklist: { documents: true, maintenance: true, fuel: true, safetyKit: true },
  lat: 10.4,
  lng: -75.5,
});
const [[depTrip]] = sql(`select coalesce((select trip_id::text from vehicle_departures where vehicle_id = '${vehicleId}' and service_date = '${today}'), 'ninguno')`);
check('El conductor marca la salida y queda en el viaje de hoy del vehículo', (departure.ok || already !== '0') && depTrip !== 'ninguno' && depTrip === tripOf(vehicleId, today), `${departure.status} ${depTrip.slice(-4)}`);
check('La API devuelve la salida sin campos nuevos', !departure.ok || !('tripId' in (departure.data ?? {})), departure.ok ? Object.keys(departure.data ?? {}).join(',') : 'ya existía');

const freeDay = sql(`select to_char(d, 'YYYY-MM-DD') from generate_series(current_date + 400, current_date + 800, interval '1 day') d
  where not exists (select 1 from trips t where t.vehicle_id = '${vehicleId}' and t.start_date = d::date) limit 1`)[0][0];
const [[newDep]] = sql(`insert into vehicle_departures (organization_id, vehicle_id, driver_id, service_date, departed_at, checklist, source)
  values ('${orgId}', '${vehicleId}', '${driverId}', '${freeDay}', now(), '{}', 'VEHICULO') returning id`);
const firstTrip = tripOf(vehicleId, freeDay);
check('Una salida en un día sin viaje crea el viaje', firstTrip !== 'ninguno', firstTrip.slice(-4));

sql(`insert into trip_positions (organization_id, trip_id, recorded_at, lat, lng, source) values ('${orgId}', '${firstTrip}', now(), 10.4, -75.5, 'DEVICE')`);
check('Se puede registrar una posición del viaje', sql(`select count(*) from trip_positions where trip_id = '${firstTrip}'`)[0][0] === '1');

const nextDay = sql(`select to_char(d, 'YYYY-MM-DD') from generate_series(date '${freeDay}' + 1, date '${freeDay}' + 400, interval '1 day') d
  where not exists (select 1 from trips t where t.vehicle_id = '${vehicleId}' and t.start_date = d::date) limit 1`)[0][0];
sql(`update vehicle_departures set service_date = '${nextDay}' where id = '${newDep}'`);
check('Al mover la salida de día, se va al viaje del día nuevo y el viejo se conserva por su posición', tripOf(vehicleId, nextDay) !== 'ninguno' && tripOf(vehicleId, freeDay) === firstTrip, `${tripOf(vehicleId, nextDay).slice(-4)} / ${tripOf(vehicleId, freeDay).slice(-4)}`);

sql(`delete from trip_positions where trip_id = '${firstTrip}'`);
const movedTrip = tripOf(vehicleId, nextDay);
sql(`delete from vehicle_departures where id = '${newDep}'`);
check('Al borrar la única salida de un viaje, el viaje se borra', tripOf(vehicleId, nextDay) === 'ninguno' && sql(`select count(*) from trips where id = '${movedTrip}'`)[0][0] === '0', tripOf(vehicleId, nextDay));

const [[routeId]] = sql(`select id from route_templates where deleted_at is null limit 1`);
const [[runId]] = sql(`insert into route_template_runs (organization_id, route_template_id, vehicle_id, driver_id, service_date, departed_at, crew, checklist)
  values ('${orgId}', '${routeId}', '${vehicleId}', '${driverId}', '${freeDay}', now(), '[]', '{}') returning id`);
const [[runTrip]] = sql(`select trip_id from route_template_runs where id = '${runId}'`);
check('Un inicio de ruta también queda en el viaje del vehículo y día', runTrip === tripOf(vehicleId, freeDay), runTrip.slice(-4));
sql(`delete from route_template_runs where id = '${runId}'`);
sql(`delete from trips where id = '${firstTrip}' and not exists (select 1 from trip_stops where trip_id = '${firstTrip}')`);

check('Una posición sin viaje se rechaza', sqlFails(`insert into trip_positions (organization_id, trip_id, recorded_at, lat, lng, source) values ('${orgId}', gen_random_uuid(), now(), 0, 0, 'DEVICE')`));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
