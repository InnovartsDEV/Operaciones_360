// C2 · Configuración por empresa: registro de clientes por enlace de cada empresa, credenciales de Siesa por empresa
// (cifradas, nunca devueltas) y plantillas de cotización por empresa con el motor de plantillas. Al final deja BIOGER
// configurada otra vez con configurar-integraciones.mjs.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { login, call, sql, ORG, ADMIN, ROOT } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const first = (query) => sql(query)[0]?.[0] ?? null;
const stamp = Date.now().toString().slice(-6);
const OTHER_SLUG = 'aislamiento-c0';
const otherOrg = first(`select id from organization where slug = '${OTHER_SLUG}'`);
if (!otherOrg) throw new Error('Corre antes casos/41 (crea la empresa aislamiento-c0)');

const superadmin = await login(ADMIN.email, ADMIN.password);
const anonymous = { cookie: '' };

try {
  const bioger = await call(anonymous, 'GET', 'customer-portal/register/bioger');
  check('El enlace de BIOGER muestra su nombre', bioger.ok && bioger.data.name === 'BIOGER', JSON.stringify(bioger.data));
  const other = await call(anonymous, 'GET', `customer-portal/register/${OTHER_SLUG}`);
  check('El enlace de otra empresa muestra la suya', other.ok && other.data.slug === OTHER_SLUG, JSON.stringify(other.data));
  const missing = await call(anonymous, 'GET', 'customer-portal/register/no-existe-c2');
  check('Un enlace de una empresa que no existe responde 404', missing.status === 404, String(missing.status));

  const existingDocument = first(`select c.document_number from clients c where c.organization_id = '${ORG}' and c.deleted_at is null and c.document_number is not null
    and not exists (select 1 from clients o where o.organization_id = '${otherOrg}' and (o.document_number = c.document_number or o.document = c.document))
    order by c.name limit 1`);
  const registration = (document, email) => ({
    name: `Cliente C2 ${stamp}`,
    documentNumber: document,
    contact: 'Contacto C2',
    email,
    phone: '3000000000',
    address: 'Calle 1 # 2-3',
    password: 'ClienteC2#2026x',
    confirmPassword: 'ClienteC2#2026x',
  });
  const sameDocumentOther = await call(anonymous, 'POST', `customer-portal/register/${OTHER_SLUG}`, registration(existingDocument, `c2.${stamp}@cliente.test`));
  const createdInOther = first(`select organization_id from clients where email = 'c2.${stamp}@cliente.test'`);
  check('Un documento que ya es cliente de BIOGER se puede registrar en otra empresa', sameDocumentOther.ok && createdInOther === otherOrg, sameDocumentOther.ok ? '' : `${sameDocumentOther.status} ${sameDocumentOther.body?.message}`);
  const sameDocumentBioger = await call(anonymous, 'POST', 'customer-portal/register/bioger', registration(existingDocument, `c2b.${stamp}@cliente.test`));
  check('   pero en BIOGER, donde ya existe, responde 409', sameDocumentBioger.status === 409, `${sameDocumentBioger.status} ${sameDocumentBioger.body?.message ?? ''}`);

  const otherAdmin = await login('qa.otra@local.test', ADMIN.password, otherOrg);
  const forbidden = await call(otherAdmin, 'GET', `admin/organizations/${otherOrg}/integrations/siesa`);
  check('Un administrador de empresa no ve las integraciones (solo superadmin)', forbidden.status === 403, String(forbidden.status));

  const siesaBase = `admin/organizations/${otherOrg}/integrations/siesa`;
  const partial = await call(superadmin, 'PUT', siesaBase, { enabled: true, idCompania: '9', conniKey: `llave-secreta-${stamp}` });
  check('Guardar Siesa devuelve la llave tapada', partial.ok && partial.data.conniKey === '••••••' && partial.data.enabled, JSON.stringify(partial.data?.conniKey));
  const stored = first(`select config::text from organization_integrations where organization_id = '${otherOrg}' and provider = 'SIESA'`);
  check('   y en la base queda cifrada, sin el texto', stored.includes('"conniKey": "v1:') && !stored.includes(`llave-secreta-${stamp}`), stored.slice(0, 80));
  const audit = first(`select metadata::text from audit_logs where entity_type = 'OrganizationIntegration' and organization_id = '${otherOrg}' order by created_at desc limit 1`) ?? '';
  check('   y la auditoría no guarda la llave', !audit.includes(`llave-secreta-${stamp}`), audit.slice(0, 120));
  const otherSession = otherAdmin;
  const syncPartial = await call(otherSession, 'GET', 'integrations/siesa/clients/sync');
  check('Sin URL ni token, la sincronización dice qué falta en esta empresa', syncPartial.status === 503 && String(syncPartial.body?.message ?? '').includes('URL'), `${syncPartial.status} ${syncPartial.body?.message ?? ''}`);
  await call(superadmin, 'PUT', siesaBase, { baseUrl: 'http://127.0.0.1:9/EjecutarConsulta', conniToken: `token-${stamp}`, timeoutMs: 2000 });
  const syncFull = await call(otherSession, 'GET', 'integrations/siesa/clients/sync');
  check('Con todo configurado, intenta conectar con el Siesa de esta empresa (aquí no existe)', syncFull.status >= 500 && !String(syncFull.body?.message ?? '').includes('no está configurado'), `${syncFull.status} ${syncFull.body?.message ?? ''}`);
  await call(superadmin, 'PUT', siesaBase, { enabled: false, baseUrl: null, idCompania: null, conniKey: null, conniToken: null });

  const teBase = `admin/organizations/${ORG}/integrations/template-engine`;
  const teSettings = await call(superadmin, 'GET', teBase);
  check('Las plantillas de BIOGER están configuradas y la llave no se devuelve', teSettings.ok && teSettings.data.apiKey === '••••••' && !!teSettings.data.templates.QUOTE, JSON.stringify(teSettings.data?.templates?.QUOTE?.code));
  const otherTe = await call(superadmin, 'GET', `admin/organizations/${otherOrg}/integrations/template-engine`);
  check('Otra empresa no hereda las plantillas de BIOGER', otherTe.ok && otherTe.data.apiKey === null && otherTe.data.templates.QUOTE === null, JSON.stringify(otherTe.data));

  sql(`update organization_integrations set enabled = false where organization_id = '${ORG}' and provider = 'TEMPLATE_ENGINE'`);
  const pending = first(`select id from orders where organization_id = '${ORG}' and deleted_at is null and status = 'PENDIENTE_COTIZACION' order by folio limit 1`);
  if (pending) {
    const preview = await call(await login(ADMIN.email, ADMIN.password, ORG), 'POST', `orders/${pending}/quote/preview`, {
      value: 1000,
      contract: { legalRepresentative: 'Rep', legalRepresentativeDocument: '1', legalRepresentativeDocumentPlace: 'Cali', durationMonths: 1, startDate: '2026-12-08', endDate: '2027-01-08' },
    });
    check('Sin plantillas configuradas, cotizar pide configurarlas (422)', preview.status === 422 && String(preview.body?.message ?? '').includes('Configura las plantillas'), `${preview.status} ${preview.body?.message ?? ''}`);
  } else {
    console.log('  (sin solicitudes pendientes de cotización para probar el bloqueo)');
  }
} catch (error) {
  check('Sin errores inesperados', false, String(error));
} finally {
  sql(`update organization_integrations set enabled = true where organization_id = '${ORG}' and provider = 'TEMPLATE_ENGINE'`);
  try {
    execFileSync('node', [join(ROOT, 'scripts', 'modelo-estandar', 'configurar-integraciones.mjs')], { stdio: 'pipe', env: process.env });
    check('BIOGER vuelve a quedar con sus plantillas', true);
  } catch (error) {
    check('BIOGER vuelve a quedar con sus plantillas', false, String(error.stdout ?? error));
  }
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
