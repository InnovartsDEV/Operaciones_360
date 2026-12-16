import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const PORTAL_TEREW = { email: 'qa+portal-terew@local.test', password: ADMIN.password };
const PORTAL_BIOGER = { email: 'qa+portal-garcia@bioger.test', password: ADMIN.password };
const DELIVERY_PATHS = ['references', 'recurring', 'proposals', 'cartera-status'];

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const one = (query) => sql(query)[0]?.[0] ?? null;

const TEREW = one(`select id from organization where slug = 'terew'`);
if (!TEREW) throw new Error('No existe la empresa terew');

const superadmin = await login(ADMIN.email, ADMIN.password);
const original = await call(superadmin, 'GET', `admin/organizations/${TEREW}/modules`);
const originalModules = original.data?.modules;
if (!Array.isArray(originalModules)) throw new Error(`No se pudieron leer los módulos de terew: ${original.status}`);
if (originalModules.includes('WASTE')) throw new Error('terew tiene Residuos encendido; el caso necesita una empresa sin Residuos');
const withoutReceiving = originalModules.filter((module) => module !== 'RECEIVING');

async function setTerewModules(modules) {
  const r = await call(superadmin, 'PUT', `admin/organizations/${TEREW}/modules`, { modules });
  if (!r.ok) throw new Error(`No se pudieron cambiar los módulos de terew: ${r.status}`);
}

async function adminOf(organizationId) {
  const session = await login(ADMIN.email, ADMIN.password);
  await call(session, 'POST', `admin/organizations/${organizationId}/access`, {});
  const active = await call(session, 'POST', 'auth/organization/set-active', { organizationId });
  if (!active.ok) throw new Error(`set-active ${organizationId}: ${active.status}`);
  return session;
}

async function portalOrganization(portal, organizationId) {
  const r = await call(portal, 'GET', 'customer-portal/organizations');
  return r.ok ? (r.data ?? []).find((item) => item.organizationId === organizationId) : undefined;
}

async function deliveryStatuses(portal, organizationId) {
  const statuses = {};
  for (const path of DELIVERY_PATHS) {
    statuses[path] = (await call(portal, 'GET', `customer-portal/organizations/${organizationId}/deliveries/${path}`)).status;
  }
  return statuses;
}

try {
  const portalTerew = await login(PORTAL_TEREW.email, PORTAL_TEREW.password);
  const adminTerew = await adminOf(TEREW);

  await setTerewModules(withoutReceiving);
  let terew = await portalOrganization(portalTerew, TEREW);
  check('terew sin Citas de entrega: el portal recibe sus módulos', Array.isArray(terew?.enabledModules) && !terew.enabledModules.includes('RECEIVING'), JSON.stringify(terew?.enabledModules));
  check('terew: wasteEnabled sigue saliendo y es false', terew?.wasteEnabled === false);
  let statuses = await deliveryStatuses(portalTerew, TEREW);
  check('terew sin Citas de entrega: entregas del portal responden 403', Object.values(statuses).every((status) => status === 403), JSON.stringify(statuses));
  let proposals = await call(adminTerew, 'GET', 'delivery-proposals');
  check('terew sin Citas de entrega: propuestas del admin responden 403', proposals.status === 403, `${proposals.status}`);

  await setTerewModules([...withoutReceiving, 'RECEIVING']);
  terew = await portalOrganization(portalTerew, TEREW);
  check('terew con Citas de entrega: el portal lo ve en sus módulos', terew?.enabledModules?.includes('RECEIVING') === true && terew?.enabledModules?.includes('CUSTOMER_PORTAL') === true, JSON.stringify(terew?.enabledModules));
  check('terew con Citas de entrega: sigue sin Residuos', terew?.wasteEnabled === false && !terew?.enabledModules?.includes('WASTE'));
  statuses = await deliveryStatuses(portalTerew, TEREW);
  check('terew con Citas de entrega y sin Residuos: entregas del portal responden 200', Object.values(statuses).every((status) => status === 200), JSON.stringify(statuses));
  const cartera = await call(portalTerew, 'GET', `customer-portal/organizations/${TEREW}/deliveries/cartera-status`);
  check('terew: el cliente sin mora no queda bloqueado por cartera', cartera.data?.blocked === false, JSON.stringify(cartera.data));
  const references = await call(portalTerew, 'GET', `customer-portal/organizations/${TEREW}/deliveries/references`);
  check('terew: la lista de solicitudes de referencia responde', Array.isArray(references.data), `${(references.data ?? []).length} con contrato vigente y sin recogida`);
  proposals = await call(adminTerew, 'GET', 'delivery-proposals');
  check('terew con Citas de entrega: propuestas del admin responden 200', proposals.status === 200, `${proposals.status}`);
  const count = await call(adminTerew, 'GET', 'delivery-proposals/pending-count');
  check('terew con Citas de entrega: conteo de propuestas pendientes responde 200', count.status === 200, `${count.status}`);
} finally {
  await setTerewModules(originalModules);
  const restored = await call(superadmin, 'GET', `admin/organizations/${TEREW}/modules`);
  check('terew queda con sus módulos de antes', JSON.stringify(restored.data?.modules) === JSON.stringify(originalModules), JSON.stringify(restored.data?.modules));
}

const portalBioger = await login(PORTAL_BIOGER.email, PORTAL_BIOGER.password);
const bioger = await portalOrganization(portalBioger, ORG);
check('BIOGER: el portal ve Residuos y Citas de entrega', bioger?.wasteEnabled === true && bioger?.enabledModules?.includes('RECEIVING') === true, JSON.stringify(bioger?.enabledModules));
const biogerStatuses = await deliveryStatuses(portalBioger, ORG);
check('BIOGER: entregas del portal responden 200', Object.values(biogerStatuses).every((status) => status === 200), JSON.stringify(biogerStatuses));
const adminBioger = await login(ADMIN.email, ADMIN.password, ORG);
const biogerProposals = await call(adminBioger, 'GET', 'delivery-proposals');
check('BIOGER: propuestas del admin responden 200', biogerProposals.status === 200, `${biogerProposals.status}`);

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones en verde`);
if (failed) process.exit(1);
