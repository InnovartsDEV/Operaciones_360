import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const slug = `auditoria-${Date.now()}`;
const created = await call(bioger, 'POST', 'auth/organization/create', { name: `Empresa ${slug}`, slug, nit: '900123456-8' });
check('Crear la empresa de prueba', created.ok, String(created.status));
const id = created.data.id;
await call(bioger, 'POST', 'auth/organization/set-active', { organizationId: ORG });

const lastAudit = async (entityType) => {
  await new Promise((resolve) => setTimeout(resolve, 500));
  const [[organizationId = '', metadata = '{}'] = []] = sql(`select organization_id, metadata::text from audit_logs
    where entity_type = '${entityType}' and entity_id = '${id}' order by created_at desc limit 1`);
  return { organizationId, changes: JSON.parse(metadata).changes ?? {} };
};

const fleet = await call(bioger, 'PATCH', `admin/organizations/${id}/fleet-settings`, { requiresPlate: true });
const fleetAudit = await lastAudit('OrganizationFleetSettings');
check('La flota se configura con BIOGER activa', fleet.ok, String(fleet.status));
check('La auditoría de la flota queda en la empresa configurada', fleetAudit.organizationId === id, fleetAudit.organizationId);
check('La auditoría de la flota guarda el valor anterior', JSON.stringify(fleetAudit.changes) === '{"requiresPlate":{"to":true,"from":false}}', JSON.stringify(fleetAudit.changes));

const modules = await call(bioger, 'PUT', `admin/organizations/${id}/modules`, { modules: ['TMS_CORE', 'WEIGHING'] });
const modulesAudit = await lastAudit('OrganizationModules');
check('Los módulos se configuran con BIOGER activa', modules.ok, String(modules.status));
check('La auditoría de los módulos queda en la empresa configurada', modulesAudit.organizationId === id, modulesAudit.organizationId);
check(
  'La auditoría de los módulos guarda la lista anterior y la nueva',
  JSON.stringify(modulesAudit.changes.modules?.from) === '["TMS_CORE"]' && JSON.stringify(modulesAudit.changes.modules?.to) === '["TMS_CORE","WEIGHING"]',
  JSON.stringify(modulesAudit.changes),
);

const off = await call(bioger, 'PUT', `admin/organizations/${id}/modules`, { modules: ['WEIGHING'] });
const after = await call(bioger, 'GET', `admin/organizations/${id}/modules`);
check('Apagar Transporte responde 400', off.status === 400, `${off.status} ${JSON.stringify(off.body).slice(0, 200)}`);
check('Los módulos quedan como estaban', JSON.stringify(after.data?.modules) === '["TMS_CORE","WEIGHING"]', JSON.stringify(after.data));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
