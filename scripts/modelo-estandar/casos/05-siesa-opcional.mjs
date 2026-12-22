// Comprobación de D1 · Siesa opcional por organización, contra la API real (puerto 3001).
// BIOGER tiene Siesa activo; se crea una organización nueva sin Siesa y se comparan.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const stamp = Date.now().toString().slice(-6);
let seq = 0;
const newClient = (prefix) => ({
  code: `${prefix}-${stamp}`,
  name: `Cliente ${prefix} ${stamp} (prueba Siesa opcional)`,
  document: `9${stamp}00${++seq}`,
});

// --- BIOGER: Siesa activo ---------------------------------------------------
const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const c1 = await call(bioger, 'POST', 'clients', newClient('CONSIESA'));
check('BIOGER crea cliente', c1.ok, c1.ok ? '' : JSON.stringify(c1.body).slice(0, 200));
if (c1.ok) {
  const [[verified]] = sql(`select "siesa_verified" from clients where id = '${c1.data.id}'`);
  check('BIOGER: cliente nuevo queda pendiente de Siesa (siesaVerified = false)', verified === 'f', verified);
}

// --- Organización nueva: sin Siesa -----------------------------------------
const slug = `prueba-sin-siesa-${stamp}`;
const org = await call(bioger, 'POST', 'auth/organization/create', {
  name: `Empresa Prueba Sin Siesa ${stamp}`,
  slug,
  nit: `800${stamp}`,
});
if (!org.ok) {
  console.log('✘ Crear organización nueva —', JSON.stringify(org.body).slice(0, 300));
  console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
  process.exit(1);
}
check('Crear organización nueva', org.ok, org.ok ? slug : JSON.stringify(org.body).slice(0, 200));
const newOrgId = org.body?.id;
const s = await login(ADMIN.email, ADMIN.password, newOrgId);
const rows = sql(`select count(*) from organization_integrations where organization_id = '${newOrgId}'`);
check('La organización nueva no tiene integración Siesa', rows[0][0] === '0', `filas: ${rows[0][0]}`);

const c2 = await call(s, 'POST', 'clients', newClient('SINSIESA'));
check('Sin Siesa: crea cliente', c2.ok, c2.ok ? '' : JSON.stringify(c2.body).slice(0, 200));
if (c2.ok) {
  const [[verified]] = sql(`select "siesa_verified" from clients where id = '${c2.data.id}'`);
  check('Sin Siesa: cliente nuevo queda pendiente de verificación (siesaVerified = false)', verified === 'f', verified);

  const cartera = await call(s, 'GET', `integrations/siesa/clients/${c2.data.id}/cartera-status`);
  check(
    'Sin Siesa: estado de cartera al día, sin consultar Siesa',
    cartera.ok && cartera.data.hasOverdue === false && cartera.data.checkFailed === false,
    JSON.stringify(cartera.data),
  );
  const statement = await call(s, 'GET', `integrations/siesa/clients/${c2.data.id}/account-statement`);
  check('Sin Siesa: estado de cuenta responde 400 "no activo"', statement.status === 400, JSON.stringify(statement.body?.message));
}
const sync = await call(s, 'GET', 'integrations/siesa/clients/sync');
check('Sin Siesa: sincronización manual responde 400 "no activo"', sync.status === 400, JSON.stringify(sync.body?.message));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exitCode = results.every(Boolean) ? 0 : 1;
