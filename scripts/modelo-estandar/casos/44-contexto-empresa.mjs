// C3 · Contexto de empresa por petición: cada consulta a una tabla de empresa queda limitada a la empresa activa.
// Prueba peticiones simultáneas de dos empresas (sin cruces ni errores), búsquedas por id de la otra empresa (404)
// y que las pantallas de superadmin sigan viendo todas las empresas. Requiere casos/41 (empresa aislamiento-c0).
import { login, call, sql, ADMIN, ORG } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const first = (query) => sql(query)[0]?.[0] ?? null;
const otherOrg = first(`select id from organization where slug = 'aislamiento-c0'`);
if (!otherOrg) throw new Error('Corre antes casos/41 (crea la empresa aislamiento-c0)');

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const other = await login('qa.otra@local.test', ADMIN.password, otherOrg);
const dataOf = (body) => body?.data ?? body;

const stops = sql(`select id from trip_stops where organization_id = '${ORG}' order by created_at desc limit 20`).map((r) => r[0]);
const paths = ['items', 'vehicles', 'clients', 'areas', 'zones', 'parameters', 'drivers'];
const jobs = [];
for (let i = 0; i < 300; i++) {
  const isBioger = i % 2 === 1;
  const path =
    isBioger && i % 3 === 0 && stops.length > 0
      ? `schedule/services/${stops[i % stops.length]}/detail`
      : paths[i % paths.length];
  jobs.push(
    call(isBioger ? bioger : other, 'GET', path).then((r) => ({ isBioger, path, status: r.status, body: r.body })),
  );
}
const responses = await Promise.all(jobs);
const failed = responses.filter((r) => r.status >= 500 || (r.isBioger && r.status !== 200));
check(
  '300 peticiones simultáneas de dos empresas sin errores',
  failed.length === 0,
  failed.slice(0, 3).map((r) => `${r.path} ${r.status}`).join(', '),
);
const leaked = responses.filter((r) => !r.isBioger && r.status === 200 && JSON.stringify(r.body).includes(ORG));
check('La otra empresa no recibe datos de BIOGER', leaked.length === 0, leaked.slice(0, 3).map((r) => r.path).join(', '));
const biogerTypes = responses.filter((r) => r.isBioger && r.path === 'items');
check(
  'BIOGER sigue viendo sus residuos en medio de la carga',
  biogerTypes.length > 0 && biogerTypes.every((r) => (dataOf(r.body)?.items?.length ?? 0) > 0),
);

for (const [categoria, path] of [
  ['AREA', 'areas'],
  ['ZONA', 'zones'],
  [null, 'vehicles'],
  [null, 'clients'],
]) {
  const id = categoria
    ? first(`select id from nodos where organization_id = '${ORG}' and categoria = '${categoria}' limit 1`)
    : first(`select id from ${path} where organization_id = '${ORG}' limit 1`);
  if (!id) continue;
  const r = await call(other, 'GET', `${path}/${id}`);
  check(`La otra empresa no abre ${path}/:id de BIOGER (404)`, r.status === 404, String(r.status));
}

const superadmin = await login(ADMIN.email, ADMIN.password);
const organizations = await call(superadmin, 'GET', 'admin/organizations');
const ids = (dataOf(organizations.body) ?? []).map((o) => o.id);
check(
  'El superadmin sigue viendo todas las empresas',
  organizations.status === 200 && ids.includes(ORG) && ids.includes(otherOrg),
  String(organizations.status),
);
const modules = await call(superadmin, 'GET', `admin/organizations/${otherOrg}/modules`);
check('El superadmin lee los servicios de otra empresa', modules.status === 200, String(modules.status));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
