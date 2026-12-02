import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[renamed]] = sql(`select (to_regclass('configuracion_ejes') is null and to_regclass('axle_configurations') is not null)::text`);
check('configuracion_ejes pasa a axle_configurations', renamed === 'true', renamed);

const [[leftovers]] = sql(`select (select count(*) from pg_class where relname like 'configuracion_ejes%')
  + (select count(*) from pg_constraint where conname like 'configuracion_ejes%' and contype <> 'n')`);
check('No quedan llaves ni índices con el nombre viejo', leftovers === '0', leftovers);

const items = (r) => r.data?.items ?? r.data ?? [];
const list = await call(bioger, 'GET', 'axle-configurations?limit=100');
const [[total]] = sql(`select count(*) from axle_configurations where organization_id = '${ORG}' and deleted_at is null`);
check('La lista trae todas las configuraciones', list.ok && items(list).length === Number(total), `${items(list).length} de ${total}`);
check('La API conserva los nombres de los campos', ['designacion', 'numeroEjes', 'pesoMaximoKg', 'toleranciaPositivaPct'].every((k) => k in (items(list)[0] ?? {})));

const vehicleTypeId = items(list)[0].vehicleTypeId;
const name = `PRB${Date.now()}`;
const body = { vehicleTypeId, designacion: name, numeroEjes: 3, pesoMaximoKg: 28000, toleranciaPositivaPct: 2 };
const created = await call(bioger, 'POST', 'axle-configurations', body);
check('Crear una configuración', created.ok && created.data.pesoMaximoKg === 28000, String(created.status));
const id = created.data.id;

const repeated = await call(bioger, 'POST', 'axle-configurations', body);
check('Repetir la designación en el mismo tipo responde 409', repeated.status === 409, String(repeated.status));

const search = await call(bioger, 'GET', `axle-configurations?search=${name.toLowerCase()}&sort=designacion`);
check('La búsqueda la encuentra', search.ok && items(search).length === 1 && items(search)[0].id === id, `${search.status} ${items(search).length}`);

const edited = await call(bioger, 'PATCH', `axle-configurations/${id}`, { pesoMaximoKg: 29000 });
check('Editar el peso máximo no cambia lo demás', edited.ok && edited.data.pesoMaximoKg === 29000 && edited.data.numeroEjes === 3 && edited.data.designacion === name, String(edited.status));

await new Promise((resolve) => setTimeout(resolve, 500));
const [[from = '', to = ''] = []] = sql(`select metadata->'changes'->'pesoMaximoKg'->>'from', metadata->'changes'->'pesoMaximoKg'->>'to'
  from audit_logs where entity_type = 'AxleConfiguration' and entity_id = '${id}' and metadata->'changes' ? 'pesoMaximoKg' and action like '%updated' limit 1`);
check('La auditoría guarda de cuánto a cuánto cambió', Number(from) === 28000 && Number(to) === 29000, `${from} → ${to}`);

const removed = await call(bioger, 'DELETE', `axle-configurations/${id}`);
const gone = await call(bioger, 'GET', `axle-configurations/${id}`);
check('Borrarla la saca de la API', removed.ok && gone.status === 404, `${removed.status} ${gone.status}`);

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
