import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { accounts, repo, session, superadminCredentials } from './api.mjs';

async function waitApi() {
  for (let i = 0; i < 60; i++) {
    const ok = await fetch(`${accounts.api}/api/auth/ok`).then((r) => r.ok).catch(() => false);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 3000));
  }
}
await waitApi();
const admin = session();
const sa = superadminCredentials();
await admin.login(sa.email, sa.password);
const orgs = await admin.call('GET', '/api/admin/organizations');
const org = (orgs.json.data ?? []).find((o) => o.slug === accounts.orgSlug);
await admin.call('POST', `/api/admin/organizations/${org.id}/access`);
await admin.activate();

async function findUser(email) {
  const r = await admin.call('GET', `/api/auth/admin/list-users?searchValue=${encodeURIComponent(email)}&searchField=email&limit=5`);
  return (r.json.users ?? []).find((u) => u.email === email) ?? null;
}

async function setPassword(userId, password) {
  const r = await admin.call('POST', '/api/auth/admin/set-user-password', { userId, newPassword: password });
  if (r.status !== 200) throw new Error(`set-user-password -> ${r.status} ${JSON.stringify(r.json)}`);
}

async function ensureMember(key, role) {
  const c = accounts[key];
  let user = await findUser(c.email);
  if (!user) {
    const r = await admin.call('POST', '/api/members/account', { name: c.name, username: c.username, email: c.email, role });
    if (r.status >= 300) throw new Error(`crear ${key} -> ${r.status} ${JSON.stringify(r.json)}`);
    user = await findUser(c.email);
  }
  await setPassword(user.id, c.password);
  await admin.call('POST', '/api/auth/admin/update-user', { userId: user.id, data: { emailVerified: true } });
  console.log(`${key} listo`);
}
const c = accounts.comercial;
await ensureMember('comercial', 'comercial');
await ensureMember('admin', 'admin');

const out = execFileSync('node', ['-r', 'ts-node/register', 'scripts/seed-demo-manual.ts', ...process.argv.slice(2)], {
  cwd: path.join(repo, 'apps/api'),
  env: { ...process.env, DEMO_COMERCIAL_EMAIL: c.email, TS_NODE_TRANSPILE_ONLY: 'true' },
  encoding: 'utf8',
});
const seed = JSON.parse(out.trim().split('\n').pop());
await new Promise((r) => setTimeout(r, 8000));
await waitApi();
await admin.login(sa.email, sa.password);
await admin.activate();
console.log('seed', seed);
if (process.argv.includes('--limpiar')) process.exit(0);

const portal = await admin.call('POST', `/api/clients/${seed.clientId}/portal-access`);
if (portal.status >= 300) throw new Error(`portal-access -> ${portal.status} ${JSON.stringify(portal.json)}`);
const clientUser = await findUser(accounts.client.email);
await setPassword(clientUser.id, accounts.client.password);
await admin.call('POST', '/api/auth/admin/update-user', { userId: clientUser.id, data: { emailVerified: true } });
console.log('cliente portal listo');

const drv = await admin.call('POST', `/api/drivers/${seed.driverId}/portal-access`);
if (drv.status >= 300) throw new Error(`driver portal-access -> ${drv.status} ${JSON.stringify(drv.json)}`);
const pw = await admin.call('POST', `/api/drivers/${seed.driverId}/portal-access/password`, { password: accounts.driver.password });
if (pw.status >= 300) throw new Error(`driver password -> ${pw.status} ${JSON.stringify(pw.json)}`);
console.log('conductor listo');

for (const who of ['comercial', 'admin', 'client', 'driver']) {
  const s = session();
  const r = await s.call('POST', '/api/auth/sign-in/email', { email: accounts[who].email, password: accounts[who].password });
  console.log('login', who, r.status, r.json?.twoFactorRedirect ? '2FA' : '');
}
