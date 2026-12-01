// Comprobación de D5.4b · lo recolectado amarrado a la línea, contra la API real (puerto 3001).
// Programa un servicio, registra lo recogido (un residuo programado y uno no programado), edita los
// residuos del servicio y revisa que la base mantenga el amarre de cada recolección con su línea.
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

const [[oldGone]] = sql(`select (to_regclass('scheduled_service_discharges') is null)::text`);
check('La tabla scheduled_service_discharges ya no existe', oldGone === 'true', oldGone);

const [[total, linked, wrong, missed]] = sql(`select
  (select count(*) from stop_collections),
  (select count(*) from stop_collections where trip_stop_line_id is not null),
  (select count(*) from stop_collections c join trip_stop_results r on r.id = c.trip_stop_result_id
     join trip_stop_lines l on l.id = c.trip_stop_line_id
     where l.trip_stop_id <> r.trip_stop_id or l.item_type_id <> c.item_type_id),
  (select count(*) from stop_collections c join trip_stop_results r on r.id = c.trip_stop_result_id
     join trip_stop_lines l on l.trip_stop_id = r.trip_stop_id and l.item_type_id = c.item_type_id
     where c.trip_stop_line_id is null)`);
check('Cada recolección apunta a la línea de su parada e ítem, o a ninguna si no estaba programado', total !== '0' && wrong === '0' && missed === '0', `${total} recolecciones, ${linked} amarradas, ${wrong} mal amarradas, ${missed} sin amarrar teniendo línea`);

const KG = sql(`select p.id from parameters p where p.code = 'KG' limit 1`)[0][0];
const [[vehicleId]] = sql(`select id from vehicles where plate = 'PRB101' and deleted_at is null`);
const [[clientId, wastes]] = sql(`select c.id, string_agg(distinct tr.waste_type_id::text, ',') from clients c
  join ${CLIENTE_TARIFA_RESIDUO} ctr on ctr.client_id = c.id
  join ${TARIFA_RESIDUO} tr on tr.id = ctr.tarifa_residuo_id and tr.status = 'ACTIVA' and tr.deleted_at is null
  where c.deleted_at is null and c.is_active group by c.id having count(distinct tr.waste_type_id) >= 2 order by count(*) desc limit 1`);
const [a, c] = wastes.split(',');
const short = (id) => (id ? id.slice(-4) : 'sin línea');
const linksOf = (id) =>
  Object.fromEntries(
    sql(`select c.item_type_id, coalesce(l.item_type_id::text, '') from stop_collections c
      join trip_stop_results r on r.id = c.trip_stop_result_id
      left join trip_stop_lines l on l.id = c.trip_stop_line_id
      where r.trip_stop_id = '${id}'`).map(([item, lineItem]) => [item, lineItem || null]),
  );

const created = await call(bioger, 'POST', 'scheduled-services', {
  vehicleId,
  clientId,
  serviceDate: day(171),
  pickupTime: '09:00',
  label: 'Servicio D5.4b',
  wasteTypeIds: [a],
});
check('BIOGER programa un servicio con un residuo', created.ok, created.ok ? created.data.id : JSON.stringify(created.body).slice(0, 300));
if (created.ok) {
  const id = created.data.id;
  const recorded = await call(bioger, 'PATCH', `scheduled-services/${id}/result`, {
    executionResult: 'EJECUTADO',
    servicesAttendedCount: 1,
    discharges: [
      { wasteTypeId: a, quantity: 120, measurementUnitId: KG },
      { wasteTypeId: c, quantity: 40, measurementUnitId: KG },
    ],
  });
  check('Se registra lo recogido: un residuo programado y uno no programado', recorded.ok, recorded.ok ? String(recorded.status) : JSON.stringify(recorded.body).slice(0, 300));
  if (recorded.ok) {
    let links = linksOf(id);
    check('Lo programado queda amarrado a su línea y lo no programado sin línea', links[a] === a && links[c] === null, `${short(links[a])} / ${short(links[c])}`);
    check('La API devuelve lo recogido igual que antes', (recorded.data.discharges ?? []).length === 2 && recorded.data.discharges.every((d) => 'wasteTypeId' in d && !('tripStopLineId' in d)), JSON.stringify(recorded.data.discharges?.map((d) => Object.keys(d).join(','))).slice(0, 200));

    const edited = await call(bioger, 'PATCH', `scheduled-services/${id}`, { wasteTypeIds: [c] });
    links = linksOf(id);
    check('Al editar los residuos, lo que se quitó queda sin línea y lo que se agregó se amarra solo', edited.ok && links[a] === null && links[c] === c, `${edited.status} ${short(links[a])} / ${short(links[c])}`);

    const restored = await call(bioger, 'PATCH', `scheduled-services/${id}`, { wasteTypeIds: [a, c] });
    links = linksOf(id);
    check('Al volver a programarlo todo, todo queda amarrado', restored.ok && links[a] === a && links[c] === c, `${restored.status} ${short(links[a])} / ${short(links[c])}`);

    const again = await call(bioger, 'PATCH', `scheduled-services/${id}/result`, {
      executionResult: 'EJECUTADO',
      servicesAttendedCount: 1,
      discharges: [{ wasteTypeId: c, quantity: 75, measurementUnitId: KG }],
    });
    links = linksOf(id);
    check('Al corregir lo recogido, la recolección nueva se amarra a su línea', again.ok && Object.keys(links).length === 1 && links[c] === c, `${again.status} ${JSON.stringify(Object.fromEntries(Object.entries(links).map(([k, v]) => [short(k), short(v)])))}`);

    const [[otherLine]] = sql(`select id from trip_stop_lines where trip_stop_id <> '${id}' limit 1`);
    sql(`update stop_collections set trip_stop_line_id = '${otherLine}' where trip_stop_result_id = (select id from trip_stop_results where trip_stop_id = '${id}')`);
    links = linksOf(id);
    check('Un amarre puesto a mano a otra línea lo corrige la base', links[c] === c, short(links[c]));
  }
}

const [[anyCollection]] = sql(`select id from stop_collections limit 1`);
check('Una recolección con una unidad de medida que no existe se rechaza', sqlFails(`update stop_collections set measurement_unit_id = gen_random_uuid() where id = '${anyCollection}'`));
check('Una recolección con un ítem que no existe se rechaza', sqlFails(`update stop_collections set item_type_id = gen_random_uuid() where id = '${anyCollection}'`));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
