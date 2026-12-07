// Configura las integraciones de BIOGER en la base de pruebas: llave del motor de plantillas (TEMPLATE_ENGINE_API_KEY
// de apps/api/.env, solo como fuente local) y las tres plantillas con sus series de siempre. Correr después de reset.ps1.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { login, call, ORG, ADMIN, ROOT } from './casos/lib.mjs';

const env = Object.fromEntries(
  readFileSync(join(ROOT, 'apps', 'api', '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]),
);
const apiKey = env.TEMPLATE_ENGINE_API_KEY;
if (!apiKey) throw new Error('Falta TEMPLATE_ENGINE_API_KEY en apps/api/.env');

const SERIES = { QUOTE: 'COT-', CONTRACT_FULL_CYCLE: 'BIO-', CONTRACT_DISPOSAL: 'BIO-' };
const CODES = { QUOTE: 'COTIZACION_PAB', CONTRACT_FULL_CYCLE: 'CONTRATO_CICLO_COMPLETO', CONTRACT_DISPOSAL: 'CONTRATO_DISPOSICION_FINAL' };

const superadmin = await login(ADMIN.email, ADMIN.password);
const base = `admin/organizations/${ORG}/integrations/template-engine`;
const list = await call(superadmin, 'POST', `${base}/templates`, { apiKey });
if (!list.ok) throw new Error(`No se pudieron listar las plantillas: ${list.status} ${JSON.stringify(list.body)}`);
const templates = {};
for (const [operation, code] of Object.entries(CODES)) {
  const template = list.data.find((entry) => entry.code === code);
  if (!template) throw new Error(`La llave no tiene la plantilla ${code}`);
  templates[operation] = { templateId: template.id, code: template.code, name: template.name, serie: SERIES[operation] };
}
const saved = await call(superadmin, 'PUT', base, { apiKey, templates });
if (!saved.ok) throw new Error(`No se pudo guardar: ${saved.status} ${JSON.stringify(saved.body)}`);
const test = await call(superadmin, 'POST', `${base}/test`, {});
for (const result of test.data ?? []) {
  console.log(`${result.valid ? '✔' : '✘'} ${result.operation}${result.message ? ` — ${result.message}` : ''}`);
}
process.exit((test.data ?? []).every((result) => result.valid) ? 0 : 1);
