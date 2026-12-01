// Comprobación de H13 · archivos que faltan en disco.
// Pedir una foto de evidencia cuyo archivo no está debe responder 404 con un mensaje genérico, sin la ruta del
// servidor; una foto cuyo archivo sí está debe seguir llegando igual. Se usa la API real (puerto 3001); el archivo
// de prueba se crea en apps/api/uploads y se borra al final.
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { login, call, sql, ROOT, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const UPLOADS = join(ROOT, 'apps', 'api', 'uploads');
const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const photos = sql(`select distinct e.weighing_id, r.trip_stop_id, ph.id, ph.storage_path from stop_evidences ph
  join trip_stop_results r on r.id = ph.trip_stop_result_id
  join weighing_entries e on e.trip_stop_id = r.trip_stop_id
  order by ph.id limit 2`);
const missing = photos.find(([, , , storage]) => !existsSync(join(UPLOADS, storage)));
const [weighingId, stopId, photoId] = missing ?? [];
const absent = await call(bioger, 'GET', `weighing/trips/${weighingId}/evidence/${stopId}/photos/${photoId}`);
const text = JSON.stringify(absent.body);
check('Una foto sin archivo responde 404', !!missing && absent.status === 404, String(absent.status));
check('La respuesta no trae la ruta del servidor ni el error del sistema', !text.includes('uploads') && !text.includes('ENOENT') && !text.includes(':\\\\'), text.slice(0, 120));
check('La respuesta trae el mensaje genérico', absent.body?.message === 'El archivo no está disponible.', absent.body?.message ?? '');

const [okWeighing, okStop, okPhoto, okStorage] = photos.find((p) => p !== missing) ?? photos[0];
const path = join(UPLOADS, okStorage);
const created = !existsSync(path);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
if (created) writeFileSync(path, png);
const res = await fetch(`http://localhost:3001/api/weighing/trips/${okWeighing}/evidence/${okStop}/photos/${okPhoto}`, {
  headers: { cookie: bioger.cookie, origin: 'http://localhost:5173' },
});
const bytes = Buffer.from(await res.arrayBuffer());
check('Una foto con archivo sigue llegando igual', res.status === 200 && res.headers.get('content-type') === 'image/png' && bytes.equals(created ? png : bytes), `${res.status} ${res.headers.get('content-type')} ${bytes.length} bytes`);
if (created) rmSync(path);

const [[parameterId]] = sql(`select id from parameters where organization_id = '${ORG}' and deleted_at is null
  and attributes ? 'templateUrl' limit 1`).concat([[null]]);
if (parameterId) {
  const anonymous = await call(null, 'GET', `public/form-templates/${parameterId}/download`);
  const anonymousText = JSON.stringify(anonymous.body);
  check('La descarga pública tampoco muestra rutas cuando falta el archivo', anonymous.status === 200 || (!anonymousText.includes('ENOENT') && !anonymousText.includes('uploads')), `${anonymous.status} ${anonymousText.slice(0, 80)}`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
