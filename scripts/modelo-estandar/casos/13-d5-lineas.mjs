// Comprobación de D5.4a · líneas de la parada, contra la API real (puerto 3001).
// Programa, edita y cancela un servicio por la API y revisa sus líneas en trip_stop_lines.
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

const [[oldGone]] = sql(`select (to_regclass('scheduled_service_waste_types') is null)::text`);
check('La tabla scheduled_service_waste_types ya no existe', oldGone === 'true', oldGone);

const [[lines, orphan, dupes]] = sql(`select
  (select count(*) from trip_stop_lines),
  (select count(*) from trip_stop_lines l where not exists (select 1 from trip_stops s where s.id = l.trip_stop_id)),
  (select count(*) from (select trip_stop_id, item_type_id from trip_stop_lines group by 1, 2 having count(*) > 1) x)`);
check('Cada línea pertenece a una parada y no se repite el ítem en la parada', lines !== '0' && orphan === '0' && dupes === '0', `${lines} líneas, ${orphan} huérfanas, ${dupes} repetidas`);

const [[vehicleId]] = sql(`select id from vehicles where plate = 'PRB101' and deleted_at is null`);
const [[clientId, wastes]] = sql(`select c.id, string_agg(distinct tr.waste_type_id::text, ',') from clients c
  join ${CLIENTE_TARIFA_RESIDUO} ctr on ctr.client_id = c.id
  join ${TARIFA_RESIDUO} tr on tr.id = ctr.tarifa_residuo_id and tr.status = 'ACTIVA' and tr.deleted_at is null
  where c.deleted_at is null and c.is_active group by c.id having count(distinct tr.waste_type_id) >= 2 order by count(*) desc limit 1`);
const [first, second] = wastes.split(',');
const linesOf = (id) => sql(`select item_type_id from trip_stop_lines where trip_stop_id = '${id}' order by item_type_id`).map(([w]) => w);

const created = await call(bioger, 'POST', 'scheduled-services', {
  vehicleId,
  clientId,
  serviceDate: day(170),
  pickupTime: '08:00',
  label: 'Servicio D5.4a',
  wasteTypeIds: [first, second],
});
check('BIOGER programa un servicio con dos residuos', created.ok, created.ok ? created.data.id : JSON.stringify(created.body).slice(0, 300));
if (created.ok) {
  const id = created.data.id;
  check('Quedan dos líneas en trip_stop_lines, una por residuo', JSON.stringify(linesOf(id)) === JSON.stringify([first, second].sort()), JSON.stringify(linesOf(id).map((w) => w.slice(-4))));
  check('La API devuelve los dos residuos del servicio', (created.data.wasteTypes ?? created.data.wasteTypeIds ?? []).length === 2, JSON.stringify(created.data.wasteTypes ?? created.data.wasteTypeIds)?.slice(0, 120));

  const edited = await call(bioger, 'PATCH', `scheduled-services/${id}`, { wasteTypeIds: [second] });
  check('Editar el servicio deja solo la línea del residuo que queda', edited.ok && JSON.stringify(linesOf(id)) === JSON.stringify([second]), `${edited.status} ${JSON.stringify(linesOf(id).map((w) => w.slice(-4)))}`);

  const driverView = await call(bioger, 'GET', `route-schedule/services/${id}/detail`);
  check('El detalle del servicio responde', driverView.ok, String(driverView.status));

  const removed = await call(bioger, 'DELETE', `scheduled-services/${id}`);
  check('Al cancelar el servicio sus líneas se van con él', removed.ok && linesOf(id).length === 0, `${removed.status} ${linesOf(id).length}`);
}

const [[anyLine]] = sql(`select id from trip_stop_lines limit 1`);
check('Una línea con una unidad de medida que no existe se rechaza', sqlFails(`update trip_stop_lines set measurement_unit_id = gen_random_uuid() where id = '${anyLine}'`));
check('Una línea con un ítem que no existe se rechaza', sqlFails(`update trip_stop_lines set item_type_id = gen_random_uuid() where id = '${anyLine}'`));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
