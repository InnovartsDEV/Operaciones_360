// Comprobación de D5.4d-1 · datos de residuos de lo pesado en weighing_entry_wastes.
// Mientras el código siga escribiendo en weighing_entries, la base copia los datos de residuos a la tabla
// nueva. Se comprueba que estén iguales (también para lo que crearon los casos anteriores por la API) y
// que la copia siga a cada cambio.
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
const DIFF = `select count(*) from weighing_entries e left join weighing_entry_wastes w on w.weighing_entry_id = e.id
  where w.weighing_entry_id is null
     or (e.generator_id, e.generator_name, e.generator_document, e.origin_id, e.treatment_id, e.disposal_site_id, e.manifest_number)
        is distinct from
        (w.generator_id, w.generator_name, w.generator_document, w.origin_id::text, w.treatment_id::text, w.disposal_site_id, w.manifest_number)`;
const different = () => sql(DIFF)[0][0];

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[entries, wastes]] = sql(`select (select count(*) from weighing_entries), (select count(*) from weighing_entry_wastes)`);
check('Cada entrada de báscula tiene sus datos de residuos, iguales a los de la entrada', entries === wastes && different() === '0', `${entries} entradas, ${wastes} filas de residuos, ${different()} distintas`);

const [[entryId, weighingId, manifest, treatment]] = sql(`select e.id, e.weighing_id, coalesce(e.manifest_number, ''), e.treatment_id from weighing_entries e
  join weighings w on w.id = e.weighing_id where w.organization_id = '${ORG}' order by e.created_at limit 1`);
const detail = await call(bioger, 'GET', `weighing/trips/${weighingId}/detail`);
check('El detalle del pesaje responde igual que antes', detail.ok && !JSON.stringify(detail.data).includes('wasteProfile'), String(detail.status));

sql(`update weighing_entries set manifest_number = 'MAN-D54D-0001' where id = '${entryId}'`);
const [[copied]] = sql(`select manifest_number from weighing_entry_wastes where weighing_entry_id = '${entryId}'`);
check('Al cambiar el manifiesto en la entrada, la copia lo sigue', copied === 'MAN-D54D-0001' && different() === '0', copied);
sql(`update weighing_entries set manifest_number = ${manifest ? `'${manifest}'` : 'null'} where id = '${entryId}'`);

const [[otherTreatment]] = sql(`select id from waste_treatments where id::text <> '${treatment}' limit 1`);
sql(`update weighing_entries set treatment_id = '${otherTreatment}' where id = '${entryId}'`);
const [[copiedTreatment]] = sql(`select treatment_id from weighing_entry_wastes where weighing_entry_id = '${entryId}'`);
check('Al cambiar el tratamiento, la copia lo sigue', copiedTreatment === otherTreatment, copiedTreatment.slice(-4));
sql(`update weighing_entries set treatment_id = '${treatment}' where id = '${entryId}'`);

check('Un tratamiento que no existe se rechaza', sqlFails(`update weighing_entries set treatment_id = gen_random_uuid()::text where id = '${entryId}'`));
check('Un tipo de origen que no existe se rechaza', sqlFails(`update weighing_entries set origin_id = gen_random_uuid()::text where id = '${entryId}'`));
check('Todo quedó igual después de las pruebas', different() === '0', different());

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
