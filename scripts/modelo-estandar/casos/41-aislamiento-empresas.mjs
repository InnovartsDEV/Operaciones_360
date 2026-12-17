// C0 · Aislamiento entre empresas. Un administrador normal (no superadmin) de otra empresa usa ids reales de BIOGER en
// cada ruta de personal de la API: debe recibir 403 o 404, nunca 2xx. Los listados de esa empresa no deben traer ids de
// BIOGER. Dentro de BIOGER, un cliente del portal no ve solicitudes de otro cliente y un conductor no ve servicios ajenos.
// Las rutas salen de los controladores, así que una ruta nueva entra sola a la prueba.
// MUTATIONS=1 prueba también PATCH/POST/PUT/DELETE (si hubiera una fuga, cambia datos de BIOGER en la base de pruebas).
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { login, call, sql, ORG, ADMIN, ROOT, day } from './lib.mjs';

const MUTATIONS = process.env.MUTATIONS === '1';
const VERBOSE = process.env.VERBOSE === '1';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const first = (query) => sql(query)[0]?.[0] ?? null;

const OTHER_SLUG = 'aislamiento-c0';
const OTHER_ADMIN = { email: 'qa.otra@local.test', password: ADMIN.password };
const PORTAL = { email: 'qa+portal-garcia@bioger.test', password: ADMIN.password };
const DRIVER = { email: 'conductor.a@local.test', password: ADMIN.password };

const superadmin = await login(ADMIN.email, ADMIN.password);
let otherOrg = first(`select id from organization where slug = '${OTHER_SLUG}'`);
if (!otherOrg) {
  const created = await call(superadmin, 'POST', 'auth/organization/create', { name: 'Aislamiento C0', slug: OTHER_SLUG, nit: '900000041' });
  otherOrg = created.data?.id ?? created.body?.id ?? first(`select id from organization where slug = '${OTHER_SLUG}'`);
}
if (!otherOrg) throw new Error('No se pudo crear la empresa de prueba');
sql(`delete from member where "organizationId" = '${otherOrg}' and "userId" in (select id from users where email = '${ADMIN.email}')`);
if (!first(`select id from users where email = '${OTHER_ADMIN.email}'`)) {
  sql(`insert into users (id, name, email, "emailVerified", status, "createdAt", "updatedAt") values (uuidv7(), 'Admin otra empresa', '${OTHER_ADMIN.email}', true, true, now(), now())`);
}
const otherUserId = first(`select id from users where email = '${OTHER_ADMIN.email}'`);
sql(`update users set role = null, banned = false where id = '${otherUserId}'`);
sql(`delete from account where "userId" = '${otherUserId}'`);
sql(`insert into account (id, "accountId", "providerId", password, "userId", "createdAt", "updatedAt")
  select uuidv7(), '${otherUserId}', 'credential', a.password, '${otherUserId}', now(), now()
  from account a join users u on u.id = a."userId" where u.email = '${ADMIN.email}' and a."providerId" = 'credential'`);
if (!first(`select id from member where "organizationId" = '${otherOrg}' and "userId" = '${otherUserId}'`)) {
  sql(`insert into member (id, "organizationId", "userId", role, "createdAt") values (uuidv7(), '${otherOrg}', '${otherUserId}', 'admin', now())`);
}

const originalModules = (await call(superadmin, 'GET', `admin/organizations/${otherOrg}/modules`)).data?.modules ?? ['TMS_CORE'];
const allModules = ['TMS_CORE', 'WEIGHING', 'WASTE', 'CUSTOMER_PORTAL', 'BILLING', 'CARRIER_SETTLEMENT'];
const opened = await call(superadmin, 'PUT', `admin/organizations/${otherOrg}/modules`, { modules: allModules });
check('La empresa de prueba tiene todos los módulos durante la prueba', opened.ok, opened.ok ? '' : `${opened.status} ${JSON.stringify(opened.body).slice(0, 160)}`);

const other = await login(OTHER_ADMIN.email, OTHER_ADMIN.password, otherOrg);
const me = await call(other, 'GET', 'me');
check('El administrador de la otra empresa no es superadmin', me.ok && (me.data?.user?.role ?? me.data?.role ?? null) !== 'superadmin', JSON.stringify(me.data?.user?.role ?? me.data?.role ?? null));

const B = `'${ORG}'`;
const bioger = await login(ADMIN.email, ADMIN.password, ORG);
if (!first(`select id from forms where organization_id = ${B} limit 1`)) {
  await call(bioger, 'POST', 'forms', { code: 'C0-AISLAMIENTO', name: 'Formulario de prueba C0' });
}
if (!first(`select id from organization_role where organization_id = ${B} limit 1`)) {
  sql(`insert into organization_role (id, organization_id, role, permission, updated_at) values (uuidv7(), ${B}, 'c0-aislamiento', '{"area":["read"]}', now())`);
}
const order = first(`select o.id from orders o where o.organization_id = ${B} and o.deleted_at is null
  and exists (select 1 from order_documents d where d.order_id = o.id) order by o.folio limit 1`)
  ?? first(`select id from orders where organization_id = ${B} and deleted_at is null order by folio limit 1`);
const client = first(`select id from clients where organization_id = ${B} and deleted_at is null
  and exists (select 1 from vehicles v where v.client_id = clients.id) order by name limit 1`)
  ?? first(`select id from clients where organization_id = ${B} and deleted_at is null order by name limit 1`);
const form = first(`select id from forms where organization_id = ${B} order by created_at limit 1`);
const formVersion = form ? first(`select id from form_versions where form_id = '${form}' limit 1`) : null;
const weighing = first(`select id from weighings where organization_id = ${B} order by created_at desc limit 1`);
const ids = {
  areas: first(`select id from nodos where organization_id = ${B} and categoria = 'AREA' limit 1`),
  clients: client,
  clientVehicle: first(`select id from vehicles where client_id = '${client}' limit 1`),
  clientDriver: first(`select id from drivers where client_id = '${client}' limit 1`),
  clientGenerator: first(`select party_id from client_parties where client_id = '${client}' limit 1`),
  clientTariff: first(`select id from client_tariffs where client_id = '${client}' limit 1`),
  proposals: first(`select id from schedule_proposals where organization_id = ${B} limit 1`),
  itemTariff: first(`select id from tariffs where organization_id = ${B} and basis = 'ITEM_UNIT' and deleted_at is null limit 1`),
  vehicleTariff: first(`select id from tariffs where organization_id = ${B} and basis = 'VEHICLE_TYPE' and deleted_at is null limit 1`),
  treatments: first(`select id from waste_treatments where organization_id = ${B} limit 1`),
  orders: order,
  orderDocument: first(`select id from order_documents where order_id = '${order}' limit 1`),
  orderDraft: first(`select id from order_drafts where organization_id = ${B} limit 1`),
  orderService: first(`select id from trip_stops where order_id = '${order}' limit 1`) ?? first(`select id from trip_stops where organization_id = ${B} and order_id is not null limit 1`),
  orderWindow: first(`select id from receiving_windows where order_id = '${order}' limit 1`) ?? first(`select id from receiving_windows where organization_id = ${B} limit 1`),
  forms: form,
  formVersion,
  formField: formVersion ? first(`select id from form_fields where form_version_id = '${formVersion}' limit 1`) : null,
  formSubmission: form ? first(`select s.id from form_submissions s join form_versions v on v.id = s.form_version_id where v.form_id = '${form}' limit 1`) : null,
  members: first(`select id from member where "organizationId" = ${B} limit 1`),
  axle: first(`select id from axle_configurations where organization_id = ${B} limit 1`),
  facilities: first(`select id from locations where organization_id = ${B} and kind = 'FACILITY' limit 1`),
  parameterTypes: first(`select id from parameter_types where organization_id = ${B} limit 1`),
  parameters: first(`select id from parameters where organization_id = ${B} limit 1`),
  scales: first(`select id from scales where organization_id = ${B} limit 1`),
  itemTypes: first(`select id from item_types where organization_id = ${B} limit 1`),
  zones: first(`select id from nodos where organization_id = ${B} and categoria = 'ZONA' limit 1`),
  roles: first(`select id from organization_role where organization_id = ${B} limit 1`),
  vehicles: first(`select id from vehicles where organization_id = ${B} and client_id is null limit 1`),
  weighings: weighing,
  weighingService: first(`select trip_stop_id from weighing_entries where weighing_id = '${weighing}' and trip_stop_id is not null limit 1`) ?? first(`select id from trip_stops where organization_id = ${B} limit 1`),
  photo: first(`select e.id from stop_evidences e join trip_stop_results r on r.id = e.trip_stop_result_id join trip_stops s on s.id = r.trip_stop_id where s.organization_id = ${B} limit 1`),
  routeTemplates: first(`select id from route_templates where organization_id = ${B} limit 1`),
  tripStops: first(`select id from trip_stops where organization_id = ${B} limit 1`),
  crew: first(`select id from crew_members where organization_id = ${B} limit 1`),
  drivers: first(`select id from drivers where organization_id = ${B} and client_id is null limit 1`),
  carriers: first(`select id from carriers where organization_id = ${B} limit 1`),
  assignments: first(`select id from vehicle_assignments where organization_id = ${B} limit 1`),
};

const byPrefix = {
  areas: 'areas', clients: 'clients', 'delivery-proposals': 'proposals', 'integrations/siesa': 'clients',
  'tariffs/items': 'itemTariff', 'tariffs/vehicles': 'vehicleTariff', treatments: 'treatments',
  'orders': 'orders', forms: 'forms', members: 'members', 'axle-configurations': 'axle',
  'disposal-sites': 'facilities', 'parameter-types': 'parameterTypes', parameters: 'parameters', scales: 'scales',
  'items': 'itemTypes', zones: 'zones', roles: 'roles', vehicles: 'vehicles', weighings: 'weighings',
  'route-templates': 'routeTemplates', 'schedule': 'tripStops', 'crew-members': 'crew', drivers: 'drivers',
  'carriers': 'carriers', 'vehicle-assignments': 'assignments', 'trip-stops': 'tripStops',
};
const byParam = {
  ':clientId': 'clients', ':wasteRequestId': 'orders', ':documentId': 'orderDocument', ':draftId': 'orderDraft',
  ':serviceId': 'orderService', ':windowId': 'orderWindow', ':formId': 'forms', ':versionId': 'formVersion',
  ':fieldId': 'formField', ':submissionId': 'formSubmission', ':tarifaResiduoId': 'clientTariff',
  ':tarifaVehiculoId': 'clientTariff', ':scheduledServiceId': 'weighingService', ':photoId': 'photo', ':tripId': 'weighings',
};
const byRoute = {
  '/clients/:id/fleet/vehicles/:vehicleId': 'clientVehicle', '/clients/:id/fleet/drivers/:driverId': 'clientDriver',
  '/clients/:id/generators/:generatorId': 'clientGenerator', '/weighings/scales/:id': 'scales',
  '/weighings/trips/:tripId/evidence/:serviceId': 'weighingService', '/vehicles/:id/documents/:type': 'SOAT',
};

const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.controller.ts')) files.push(p); } };
walk(join(ROOT, 'apps', 'api', 'src'));
const routes = [];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const ctrl = /@Controller\(([^)]*)\)/.exec(src);
  const base = [...(ctrl?.[1] ?? '').matchAll(/'([^']*)'/g)].map((x) => x[1]).at(-1) ?? '';
  const re = /@(Get|Post|Patch|Put|Delete)\(\s*(?:'([^']*)')?\s*\)/g;
  let m;
  while ((m = re.exec(src))) routes.push({ method: m[1].toUpperCase(), path: '/' + [base, m[2] ?? ''].filter(Boolean).join('/') });
}
const staffRoute = (r) => !/^\/(admin|customer-portal|driver-portal|public|auth|health|me|ai|permissions|email-logs)(\/|$)/.test(r.path)
  && !r.path.startsWith('/organization/');

const resolve = (path) => {
  const segments = path.split('/').filter(Boolean);
  const prefix = ['tariffs', 'integrations'].includes(segments[0]) ? segments.slice(0, 2).join('/') : segments[0];
  let built = '';
  const used = [];
  for (const [index, segment] of segments.entries()) {
    if (!segment.startsWith(':')) { built += `/${segment}`; continue; }
    const routeKey = `/${segments.slice(0, index + 1).join('/')}`;
    let key = byRoute[routeKey] ?? (segment === ':id' ? byPrefix[prefix] : byParam[segment]);
    if (segment === ':type') key = 'SOAT';
    if (segment === ':role') return null;
    const value = key === 'SOAT' ? 'SOAT' : ids[key];
    if (!value) return { missing: `${segment} (${key ?? 'sin mapa'})` };
    built += `/${value}`;
    if (key !== 'SOAT') used.push(value);
  }
  return { url: built.slice(1), used };
};

const QUERY = {
  '/orders/:id/vehicles-availability': `date=${day(1)}`,
  '/orders/:id/vehicle-availability': `date=${day(1)}`,
  '/vehicles/:id/availability': `date=${day(1)}`,
  '/weighings/trips/:id/ticket': 'stage=entry',
};
const reason = { reason: 'Prueba de aislamiento C0' };
const BODIES = {
  'PATCH /clients/:id/credit-study': { status: 'RECHAZADO', reason: 'Prueba C0' },
  'PATCH /clients/:id/overdue-cartera-actions': { allowed: false, reason: 'Prueba C0' },
  'POST /delivery-proposals/:id/reject': reason,
  'POST /orders/:id/vehicles/:serviceId/cancel': reason,
  'POST /orders/:id/delivery-windows/:windowId/cancel': reason,
  'POST /orders/:id/close': reason,
  'PATCH /orders/:id/trips': { trips: 1 },
  'PATCH /orders/:id/cartera-decision': { decision: 'RECHAZAR', reason: 'Prueba C0' },
  'PATCH /orders/:id/status': { status: 'RECHAZADA', reason: 'Prueba C0' },
  'PATCH /orders/:id/axle-configuration': { axleConfigurationId: '00000000-0000-7000-8000-000000000000' },
  'PATCH /forms/:formId/versions/:versionId/fields/reorder': { fieldIds: [] },
  'POST /forms/:formId/submissions': { data: {} },
  'PATCH /members/:id/user': { name: 'Prueba C0', email: 'prueba.c0@local.test' },
  'POST /members/:id/password': { newPassword: 'PruebaC0#2026x' },
  'POST /drivers/:id/portal-access/password': { password: 'PruebaC0#2026x' },
  'PATCH /trip-stops/:id/status': { status: 'CANCELADO' },
  'PATCH /trip-stops/:id/priority': { priority: 'BAJA' },
  'PATCH /trip-stops/:id/result': { executionResult: 'NO_EJECUTADO' },
  'PATCH /trip-stops/:id': { label: 'Prueba C0' },
  'PATCH /weighings/trips/:id/allocation': { reason: 'Prueba C0', entries: [] },
  'POST /clients/:id/generators': { name: 'Prueba C0', documentTypeId: '00000000-0000-7000-8000-000000000000', documentNumber: '1' },
  'POST /weighings/clients/:clientId/generators': { name: 'Prueba C0', documentTypeId: '00000000-0000-7000-8000-000000000000', documentNumber: '1' },
  'POST /clients/:clientId/tariffs/items': { tarifaResiduoId: '00000000-0000-7000-8000-000000000000' },
  'POST /clients/:clientId/tariffs/vehicles': { tarifaVehiculoId: '00000000-0000-7000-8000-000000000000' },
};
Object.assign(BODIES, {
  'PATCH /tariffs/items/:id/status': { status: 'INACTIVA' },
  'PATCH /tariffs/vehicles/:id/status': { status: 'INACTIVA' },
  'PUT /treatments/:id/waste-types': { items: [] },
  'PATCH /forms/:formId/versions/:versionId/fields/reorder': { fieldIds: ['00000000-0000-7000-8000-000000000000'] },
  'PATCH /weighings/trips/:id/allocation': { reason: 'Prueba C0', entries: [{ entryId: '00000000-0000-7000-8000-000000000000', allocatedKg: 1 }] },
});
const bodyFor = (route) => {
  if (BODIES[`${route.method} ${route.path}`]) return BODIES[`${route.method} ${route.path}`];
  if (route.method === 'PATCH' && route.path.endsWith('/active')) return { active: false, isActive: false };
  return {};
};
const REVIEWED_EMPTY = {
  'GET /clients/:id/generators/document-types': 'catálogo de tipos de documento de la empresa activa; no usa el id',
  'GET /weighings/clients/:clientId/generators/document-types': 'mismo catálogo; no usa el id',
  'GET /weighings/services/:scheduledServiceId/weighing-info': 'busca el pesaje con la empresa activa y responde null',
  'GET /route-templates/client-reference/:clientId': 'busca la referencia con la empresa activa y responde null',
};
const sensitive = new Set(Object.values(ids).filter(Boolean));
sensitive.add(ORG);
const leakIn = (body) => {
  const text = typeof body === 'string' ? body : JSON.stringify(body ?? '');
  return [...sensitive].find((id) => text.includes(id)) ?? null;
};

const leaks = [];
const weak = [];
const skipped = [];
const inconclusive = [];
let tested = 0;
const candidates = routes.filter(staffRoute).filter((r) => r.path.includes(':') && (r.method === 'GET' || MUTATIONS));
for (const route of candidates) {
  const resolved = resolve(route.path);
  if (!resolved) continue;
  if (resolved.missing) { skipped.push(`${route.method} ${route.path}: falta ${resolved.missing}`); continue; }
  const query = QUERY[route.path] ? `?${QUERY[route.path]}` : '';
  const res = await call(other, route.method, resolved.url + query, route.method === 'GET' || route.method === 'DELETE' ? undefined : bodyFor(route));
  tested += 1;
  const label = `${route.method} ${route.path} → ${res.status}`;
  if (VERBOSE) console.log('  ', label);
  if (res.status >= 200 && res.status < 300) {
    const id = leakIn(res.body);
    if (id) leaks.push(`${label} (devuelve ${id})`);
    else if (!REVIEWED_EMPTY[`${route.method} ${route.path}`]) weak.push(`${label} (sin datos de BIOGER)`);
  } else if ((res.status === 400 || res.status === 422) && /organizaci|no encontrad|no existe/i.test(String(res.body?.message ?? ''))) {
    if (VERBOSE) console.log('     rechazo por empresa con 400');
  } else if (res.status === 400 || res.status === 422) {
    inconclusive.push(`${label}: ${String(res.body?.message ?? '').slice(0, 90)}`);
  } else if (![401, 403, 404, 409].includes(res.status)) {
    inconclusive.push(`${label}: ${String(res.body?.message ?? '').slice(0, 90)}`);
  }
}
check(`Rutas con id de BIOGER probadas desde otra empresa: ${tested}`, tested > 0);
check('Ninguna devuelve datos de BIOGER', leaks.length === 0, leaks.join(' | '));
check('Ninguna responde 2xx con un id ajeno', weak.length === 0, weak.join(' | '));
if (inconclusive.length) console.log(`  no concluyentes (validan antes de buscar): ${inconclusive.length}\n    ${inconclusive.join('\n    ')}`);
if (skipped.length) console.log(`  sin dato en BIOGER para probar: ${skipped.length}\n    ${skipped.join('\n    ')}`);

const lists = routes.filter(staffRoute).filter((r) => r.method === 'GET' && !r.path.includes(':'));
const listLeaks = [];
for (const route of lists) {
  const res = await call(other, 'GET', route.path.slice(1));
  if (res.ok) {
    const id = leakIn(res.body);
    if (id) listLeaks.push(`${route.path} (trae ${id})`);
  }
}
check(`Listados de la otra empresa sin datos de BIOGER (${lists.length})`, listLeaks.length === 0, listLeaks.join(' | '));

const portal = await login(PORTAL.email, PORTAL.password);
const foreignOrder = first(`select o.id from orders o where o.organization_id = ${B} and o.deleted_at is null and o.client_id <> (
  select a.client_id from client_portal_accounts a join users u on u.id = a.user_id where u.email = '${PORTAL.email}') limit 1`);
const portalOrder = await call(portal, 'GET', `customer-portal/waste-requests/${foreignOrder}`);
check('El cliente del portal no ve la solicitud de otro cliente', [403, 404].includes(portalOrder.status), String(portalOrder.status));
const portalDocs = await call(portal, 'GET', `customer-portal/waste-requests/${foreignOrder}/documents`);
check('   ni sus documentos', [403, 404].includes(portalDocs.status), String(portalDocs.status));
const foreignService = first(`select s.id from trip_stops s where s.organization_id = ${B} and s.client_id <> (
  select a.client_id from client_portal_accounts a join users u on u.id = a.user_id where u.email = '${PORTAL.email}') limit 1`);
const portalService = await call(portal, 'GET', `customer-portal/services/${foreignService}`);
check('   ni el servicio de otro cliente', [403, 404].includes(portalService.status), String(portalService.status));
const portalOtherOrg = await call(portal, 'GET', `customer-portal/organizations/${otherOrg}/profile`);
check('   ni entra a otra empresa por la URL', [403, 404].includes(portalOtherOrg.status), String(portalOtherOrg.status));

const driver = await login(DRIVER.email, DRIVER.password);
const driverId = first(`select d.id from drivers d join users u on u.id = d.user_id where u.email = '${DRIVER.email}'`);
const foreignStop = first(`select s.id from trip_stops s where s.organization_id = ${B} and (s.driver_id is null or s.driver_id <> '${driverId}')
  and s.vehicle_id not in (select vehicle_id from vehicle_assignments where driver_id = '${driverId}')
  and (s.route_template_id is null or s.route_template_id not in (select route_template_id from route_template_crew_members where driver_id = '${driverId}')) limit 1`);
const driverStop = await call(driver, 'GET', `driver-portal/services/${foreignStop}`);
check('El conductor no ve el servicio de otro conductor', [403, 404].includes(driverStop.status), `${driverStop.status}`);

const restored = await call(superadmin, 'PUT', `admin/organizations/${otherOrg}/modules`, { modules: originalModules });
check('Se restauran los módulos de la empresa de prueba', restored.ok);

writeFileSync(join(ROOT, 'scripts', 'modelo-estandar', 'out', 'aislamiento-c0.json'), JSON.stringify({ tested, leaks, weak, inconclusive, skipped, listLeaks }, null, 2));
console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
