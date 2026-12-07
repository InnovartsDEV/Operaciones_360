// Comprobación de D1 · F1.5, módulos por organización, contra la API real (puerto 3001).
// BIOGER tiene todos los módulos; una organización nueva arranca con TMS_CORE y portal de clientes (C4: solicitudes es el servicio ORDERS).
import { login, call, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const stamp = Date.now().toString().slice(-6);

const CORE = ['clients', 'vehicles', 'drivers', 'transportation-companies', 'fixed-routes', 'waste-types', 'disposal-sites', 'tarifas-residuo', 'tarifas-vehiculo', 'members'];
const ORDERS = ['waste-requests', 'waste-requests/notification-settings'];
const WASTE = ['treatments', 'delivery-proposals'];
const WEIGHING = ['axle-configurations', 'scales', 'weighing/trips', 'organization/weighing-settings'];

async function expectStatus(session, label, paths, expected) {
  for (const path of paths) {
    const r = await call(session, 'GET', path);
    const detail = r.status === expected ? '' : `${r.status} ${JSON.stringify(r.body?.message ?? r.body).slice(0, 160)}`;
    check(`${label}: GET ${path} responde ${expected}`, r.status === expected, detail);
  }
}

// --- BIOGER: todos los módulos ---------------------------------------------
const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const biogerModules = await call(bioger, 'GET', 'organization/modules');
check(
  'BIOGER tiene todos los servicios que usa (C4)',
  JSON.stringify(biogerModules.data?.modules) === JSON.stringify(['TMS_CORE', 'ORDERS', 'QUOTES', 'CREDIT_CHECK', 'CUSTOMER_PORTAL', 'RECEIVING', 'WEIGHING', 'WASTE', 'BILLING']),
  JSON.stringify(biogerModules.data),
);
await expectStatus(bioger, 'BIOGER', [...CORE, ...ORDERS, ...WASTE, ...WEIGHING], 200);

// --- Organización nueva: solo TMS_CORE ---------------------------------------
const slug = `prueba-modulos-${stamp}`;
const org = await call(bioger, 'POST', 'auth/organization/create', {
  name: `Empresa Prueba Modulos ${stamp}`,
  slug,
  nit: `801${stamp}`,
});
if (!org.ok) {
  console.log('✘ Crear organización nueva —', JSON.stringify(org.body).slice(0, 300));
  process.exit(1);
}
const newOrgId = org.body?.id;
check('Crear organización nueva', !!newOrgId, slug);

const nueva = await login(ADMIN.email, ADMIN.password, newOrgId);
const newModules = await call(nueva, 'GET', 'organization/modules');
check('La organización nueva arranca con TMS_CORE y portal de clientes', JSON.stringify(newModules.data?.modules) === '["TMS_CORE","CUSTOMER_PORTAL"]', JSON.stringify(newModules.data));
await expectStatus(nueva, 'Nueva', CORE, 200);
await expectStatus(nueva, 'Nueva sin solicitudes', ORDERS, 403);
await expectStatus(nueva, 'Nueva sin residuos', WASTE, 403);
await expectStatus(nueva, 'Nueva sin báscula', WEIGHING, 403);

const client = await call(nueva, 'POST', 'clients', {
  code: `MOD-${stamp}`,
  name: `Cliente Prueba Modulos ${stamp}`,
  document: `9${stamp}007`,
});
check('Nueva crea un cliente', client.ok, client.ok ? '' : JSON.stringify(client.body).slice(0, 200));
if (client.ok) {
  const fleet = await call(nueva, 'GET', `clients/${client.data.id}/fleet/vehicles`);
  check('Nueva ve la flota del cliente (TMS_CORE)', fleet.status !== 403, String(fleet.status));
  const generators = await call(nueva, 'GET', `clients/${client.data.id}/generators`);
  check(
    'Generadores del cliente: 403 que dice qué módulo falta',
    generators.status === 403 && String(generators.body?.message ?? '').includes('Residuos'),
    `${generators.status} ${JSON.stringify(generators.body?.message)}`,
  );
}

// --- Superadmin activa y desactiva módulos -----------------------------------
const on = await call(nueva, 'PUT', `admin/organizations/${newOrgId}/modules`, { modules: ['TMS_CORE', 'WASTE'] });
check('Superadmin activa WASTE', on.ok && JSON.stringify(on.data?.modules) === '["TMS_CORE","WASTE"]', JSON.stringify(on.body).slice(0, 200));
await expectStatus(nueva, 'Nueva con residuos', ['treatments'], 200);
await expectStatus(nueva, 'Nueva con residuos, sin báscula', ['scales'], 403);

const off = await call(nueva, 'PUT', `admin/organizations/${newOrgId}/modules`, { modules: ['TMS_CORE'] });
check('Superadmin vuelve a dejar solo TMS_CORE', off.ok, JSON.stringify(off.body).slice(0, 200));
await expectStatus(nueva, 'Nueva otra vez sin residuos', ['treatments'], 403);

const invalid = await call(nueva, 'PUT', `admin/organizations/${newOrgId}/modules`, { modules: ['NO_EXISTE'] });
check('Rechaza un módulo que no existe', invalid.status === 400, String(invalid.status));

const biogerAfter = await call(bioger, 'GET', 'organization/modules');
check('BIOGER no cambió', JSON.stringify(biogerAfter.data) === JSON.stringify(biogerModules.data));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
