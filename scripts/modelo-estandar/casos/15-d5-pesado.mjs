// Comprobación de D5.4c · lo pesado en báscula amarrado a la línea, contra la base y la API real (puerto 3001).
// Revisa el amarre de las entradas de báscula de la base restaurada y lo pone a prueba quitando, volviendo
// a crear y cambiando líneas, y cambiando el ítem de una entrada.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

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
const short = (id) => (id ? id.slice(-4) : 'sin línea');
const lineOf = (entryId) => { const [[v]] = sql(`select coalesce(trip_stop_line_id::text, 'ninguna') from weighing_entries where id = '${entryId}'`); return v === 'ninguna' ? null : v; };

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[oldGone]] = sql(`select (to_regclass('disposal_trip_entries') is null)::text`);
check('La tabla disposal_trip_entries ya no existe', oldGone === 'true', oldGone);

const [[total, linked, wrong, missed]] = sql(`select
  (select count(*) from weighing_entries),
  (select count(*) from weighing_entries where trip_stop_line_id is not null),
  (select count(*) from weighing_entries e join trip_stop_lines l on l.id = e.trip_stop_line_id
     where l.trip_stop_id <> e.trip_stop_id or l.item_type_id <> e.item_type_id),
  (select count(*) from weighing_entries e join trip_stop_lines l on l.trip_stop_id = e.trip_stop_id and l.item_type_id = e.item_type_id
     where e.trip_stop_line_id is null)`);
check('Cada entrada de báscula apunta a la línea de su parada e ítem', total !== '0' && wrong === '0' && missed === '0', `${total} entradas, ${linked} amarradas, ${wrong} mal amarradas, ${missed} sin amarrar teniendo línea`);

const [[orphanClient]] = sql(`select count(*) from weighing_entries e where e.client_id is not null and not exists (select 1 from clients c where c.id = e.client_id)`);
check('El cliente de cada entrada existe', orphanClient === '0', orphanClient);

const [[entryId, weighingId, stopId, itemId, lineId]] = sql(`select e.id, e.weighing_id, e.trip_stop_id, e.item_type_id, e.trip_stop_line_id from weighing_entries e
  where e.trip_stop_line_id is not null order by e.created_at limit 1`);

const detail = await call(bioger, 'GET', `weighings/trips/${weighingId}/detail`);
const entries = detail.data?.trip?.entries ?? detail.data?.entries ?? [];
check('El detalle del pesaje responde con sus entradas, sin campos nuevos', detail.ok && entries.length > 0 && entries.every((e) => !('tripStopLineId' in e)), `${detail.status} ${entries.length} entradas`);

const [[lineOrg, declared, unit]] = sql(`select organization_id, coalesce(declared_quantity::text, 'null'), coalesce(measurement_unit_id::text, 'null') from trip_stop_lines where id = '${lineId}'`);
sql(`delete from trip_stop_lines where id = '${lineId}'`);
check('Si se borra la línea, la entrada queda sin línea', lineOf(entryId) === null, short(lineOf(entryId)));

const [[newLine]] = sql(`insert into trip_stop_lines (organization_id, trip_stop_id, item_type_id, declared_quantity, measurement_unit_id)
  values ('${lineOrg}', '${stopId}', '${itemId}', ${declared === 'null' ? 'null' : declared}, ${unit === 'null' ? 'null' : `'${unit}'`}) returning id`);
check('Al volver a crear la línea, la entrada se amarra sola', lineOf(entryId) === newLine, `${short(lineOf(entryId))} = ${short(newLine)}`);

const [[otherItem]] = sql(`select i.id from item_types i where not exists (select 1 from trip_stop_lines l where l.trip_stop_id = '${stopId}' and l.item_type_id = i.id)
  and not exists (select 1 from weighing_entries e where e.trip_stop_id = '${stopId}' and e.item_type_id = i.id) limit 1`);
sql(`update weighing_entries set item_type_id = '${otherItem}' where id = '${entryId}'`);
check('Una entrada de un ítem que no estaba programado queda sin línea', lineOf(entryId) === null, short(lineOf(entryId)));
sql(`update weighing_entries set item_type_id = '${itemId}' where id = '${entryId}'`);
check('Al devolverle su ítem, vuelve a su línea', lineOf(entryId) === newLine, short(lineOf(entryId)));

const [[otherLine]] = sql(`select id from trip_stop_lines where trip_stop_id <> '${stopId}' limit 1`);
sql(`update weighing_entries set trip_stop_line_id = '${otherLine}' where id = '${entryId}'`);
check('Un amarre puesto a mano a otra línea lo corrige la base', lineOf(entryId) === newLine, short(lineOf(entryId)));

const [[collections]] = sql(`select count(*) from stop_collections c join trip_stop_results r on r.id = c.trip_stop_result_id
  where r.trip_stop_id = '${stopId}' and c.item_type_id = '${itemId}' and c.trip_stop_line_id is distinct from '${newLine}'`);
check('Lo recolectado de esa parada e ítem también quedó en la línea nueva', collections === '0', collections);

check('Una entrada con un cliente que no existe se rechaza', sqlFails(`update weighing_entries set client_id = gen_random_uuid() where id = '${entryId}'`));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
