// Comprobación de D5.3 · pesajes colgados del viaje, contra la API real (puerto 3001).
// Revisa que cada pesaje esté en el viaje de su vehículo y día, que una llegada de cliente deje su
// parada y su pesaje en el mismo viaje, y que un viaje solo se borre cuando no le quedan paradas ni pesajes.
import { login, call, sql, ORG, ADMIN, day } from './lib.mjs';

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

const [[oldGone]] = sql(`select (to_regclass('disposal_trips') is null)::text`);
check('La tabla disposal_trips ya no existe', oldGone === 'true', oldGone);

const [[weighings, noTrip, wrongTrip]] = sql(`select
  (select count(*) from weighings),
  (select count(*) from weighings where trip_id is null),
  (select count(*) from weighings w join trips t on t.id = w.trip_id where t.vehicle_id <> w.vehicle_id or w.service_date not between t.start_date and coalesce(t.end_date, t.start_date))`);
check('Cada pesaje está en el viaje de su vehículo y su día', noTrip === '0' && wrongTrip === '0' && weighings !== '0', `${weighings} pesajes, ${noTrip} sin viaje, ${wrongTrip} en otro viaje`);

const [[emptyTrips]] = sql(`select (select count(*) from trips t where not exists (select 1 from trip_stops s where s.trip_id = t.id) and not exists (select 1 from weighings w where w.trip_id = t.id) and not exists (select 1 from vehicle_departures d where d.trip_id = t.id) and not exists (select 1 from route_template_runs r where r.trip_id = t.id) and not exists (select 1 from trip_positions p where p.trip_id = t.id))`);
check('No hay viajes vacíos (sin paradas, pesajes, salidas, inicios de ruta ni posiciones)', emptyTrips === '0', emptyTrips);

const [[sharedTrips]] = sql(`select count(distinct w.trip_id) from weighings w join trip_stops s on s.trip_id = w.trip_id`);
check('Los pesajes comparten viaje con las paradas de ese día', sharedTrips !== '0', `${sharedTrips} viajes con paradas y pesajes`);

const [[ticketTrip]] = sql(`select id from weighings where ticket_number is not null order by ticket_number limit 1`);
const ticket = await call(bioger, 'GET', `weighings/trips/${ticketTrip}/detail`);
check('Un tiquete viejo se sigue abriendo por su mismo id', ticket.ok && ticket.data?.trip?.id === ticketTrip, String(ticket.status));

// --- Llegada de un cliente por la API ---------------------------------------------------
const [[clientVehicle]] = sql(`select v.id from vehicles v where v.client_id is not null and v.deleted_at is null
  and not exists (select 1 from weighings w where w.vehicle_id = v.id and w.status in ('PENDIENTE_INGRESO', 'EN_PLANTA'))
  order by v.plate limit 1`);
const arrival = await call(bioger, 'POST', 'weighings/client-arrivals', { vehicleId: clientVehicle, manifestNumber: 'MAN-D53' });
check('BIOGER registra la llegada de un vehículo de cliente', arrival.ok, arrival.ok ? '' : JSON.stringify(arrival.body).slice(0, 300));
if (arrival.ok) {
  const [[source, sameVehicleDay]] = sql(`select t.source, (t.vehicle_id = w.vehicle_id and t.start_date = w.service_date)::text
    from weighings w join trips t on t.id = w.trip_id where w.vehicle_id = '${clientVehicle}' order by w.created_at desc limit 1`);
  check('El pesaje de la llegada queda en un viaje de llegada de cliente de ese vehículo y día', source === 'CLIENT_ARRIVAL' && sameVehicleDay === 'true', `${source} ${sameVehicleDay}`);
}

// --- Reglas de la base: viaje creado, compartido y borrado -------------------------------
const [[vehicleId, plate]] = sql(`select id, plate from vehicles where plate = 'PRB101' and deleted_at is null`);
const testDay = day(160);
const tripsOn = () => sql(`select id from trips where vehicle_id = '${vehicleId}' and start_date = '${testDay}'`).map(([id]) => id);
sql(`delete from weighings where vehicle_id = '${vehicleId}' and service_date = '${testDay}'`);
const [[weighingId]] = sql(`insert into weighings (organization_id, vehicle_id, plate, service_date, trip_number, status, updated_at)
  values ('${ORG}', '${vehicleId}', '${plate}', '${testDay}', 1, 'FINALIZADO', now()) returning id`);
const [[weighingTrip]] = sql(`select trip_id from weighings where id = '${weighingId}'`);
check('Un pesaje sin servicios crea su propio viaje', tripsOn().length === 1 && tripsOn()[0] === weighingTrip, weighingTrip);

const [[stopId]] = sql(`insert into trip_stops (organization_id, vehicle_id, service_date, label)
  values ('${ORG}', '${vehicleId}', '${testDay}', 'Parada D5.3') returning id`);
const [[stopTrip]] = sql(`select trip_id from trip_stops where id = '${stopId}'`);
check('Una parada de ese vehículo y día usa el mismo viaje del pesaje', stopTrip === weighingTrip, stopTrip);

sql(`delete from trip_stops where id = '${stopId}'`);
check('Al borrar la parada, el viaje sigue porque le queda el pesaje', tripsOn().length === 1, String(tripsOn().length));
sql(`delete from weighings where id = '${weighingId}'`);
check('Al borrar el pesaje, el viaje que quedó vacío se borra', tripsOn().length === 0, String(tripsOn().length));

const [[anyWeighing]] = sql(`select id from weighings limit 1`);
check('Un pesaje sin viaje se rechaza', sqlFails(`update weighings set trip_id = null where id = '${anyWeighing}'`));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
