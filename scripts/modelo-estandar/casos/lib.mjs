// Utilidades para crear casos de prueba contra la API de la rama (base postgres-estandar).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(here, '..', '..', '..');
export const API = process.env.API_URL ?? 'http://localhost:3001/api';
const STATE = join(here, '..', 'out', 'casos-state.json');

/** Ids creados por los casos, para que cada grupo pueda usar los del anterior. */
export const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
export function save(key, value) {
  state[key] = value;
  writeFileSync(STATE, JSON.stringify(state, null, 2));
  return value;
}

/** Sesión: cookie de better-auth por usuario. */
export async function login(email, password, organizationId) {
  const res = await fetch(`${API}/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`login ${email}: ${res.status} ${await res.text()}`);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const session = { cookie };
  if (organizationId) {
    const r = await call(session, 'POST', 'auth/organization/set-active', { organizationId });
    if (!r.ok) throw new Error(`set-active: ${r.status} ${JSON.stringify(r.body)}`);
  }
  return session;
}

// Node reutiliza la conexión; si el servidor la cerró por inactividad (p. ej. tras varias consultas a la
// base), la primera llamada falla con ECONNRESET sin llegar a la API. Se reintenta una sola vez.
async function fetchOnce(url, init) {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (error?.cause?.code !== 'ECONNRESET') throw error;
    return fetch(url, init);
  }
}

export async function call(session, method, path, body, { headers = {} } = {}) {
  const res = await fetchOnce(`${API}/${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:5173',
      ...(session?.cookie ? { cookie: session.cookie } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // better-auth renueva cookies (p. ej. al activar la organización): se guardan en la sesión.
  if (session) {
    const jar = new Map(session.cookie ? session.cookie.split('; ').map((c) => c.split(/=(.*)/s).slice(0, 2)) : []);
    for (const c of res.headers.getSetCookie()) {
      const [k, v] = c.split(';')[0].split(/=(.*)/s);
      jar.set(k, v);
    }
    session.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  const text = await res.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { ok: res.ok, status: res.status, body: parsed, data: parsed?.data ?? parsed };
}

/** Llama y registra el resultado. Lanza si falla, salvo que se pida tolerar. */
export async function step(name, session, method, path, body, { allowFail = false } = {}) {
  const r = await call(session, method, path, body);
  const msg = r.ok ? 'ok' : JSON.stringify(r.body?.message ?? r.body).slice(0, 300);
  console.log(`${r.ok ? '✔' : '✘'} ${r.status} ${name} — ${msg}`);
  if (!r.ok && !allowFail) throw new Error(`Falló: ${name}`);
  return r;
}

/** Consulta de una fila a la base de pruebas. */
export function sql(query) {
  const out = execFileSync(
    'docker',
    ['compose', 'exec', '-T', 'postgres-estandar', 'psql', '-U', 'estandar', '-d', process.env.CASOS_DB ?? 'estandar', '-tA', '-F', '|', '-c', query],
    { cwd: ROOT, encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } },
  );
  return out.trim().split('\n').filter(Boolean).map((l) => l.split('|'));
}

/** Cambia el estado de una solicitud por SQL y deja su fila en el historial (desde W3a no hay trigger), con la acción PRUEBA_SQL. */
export function setOrderStatus(orderId, status, extraSet = '') {
  const extra = extraSet.trim() ? `, ${extraSet.trim()}` : '';
  return sql(`with old as (select id, status, organization_id, workflow_version_id from orders where id = '${orderId}' for update),
    upd as (update orders o set status = '${status}'${extra} from old where o.id = old.id
            returning o.id, o.status_reason, o.status_changed_by)
    insert into order_status_changes (organization_id, order_id, workflow_version_id, from_status, to_status, reason, changed_by_user_id, changed_at, action)
    select old.organization_id, old.id, old.workflow_version_id, old.status, '${status}', upd.status_reason, upd.status_changed_by, now(), 'PRUEBA_SQL'
    from old join upd on upd.id = old.id where old.status is distinct from '${status}'`);
}

// Desde D6.2b tarifa_residuo y tarifa_vehiculo no existen: estas expresiones devuelven la tabla vieja si
// está, o la arman desde tariffs con las mismas columnas, para que los casos sirvan antes y después.
const hasOldTariffs = sql(`select (to_regclass('tarifa_residuo') is not null)::text`)[0][0] === 'true';
export const TARIFA_RESIDUO = hasOldTariffs
  ? 'tarifa_residuo'
  : `(select t.*, t.item_type_id as waste_type_id, d.treatment_id as tratamiento_id from tariffs t
      join tariff_waste_dimensions d on d.tariff_id = t.id where t.basis = 'ITEM_UNIT')`;
export const TARIFA_VEHICULO = hasOldTariffs ? 'tarifa_vehiculo' : `(select * from tariffs where basis = 'VEHICLE_TYPE')`;

// Igual para las tarifas de cliente desde D6.3b: la tabla vieja si está, o su equivalente desde client_tariffs.
const hasOldClientTariffs = sql(`select (to_regclass('cliente_tarifa_residuo') is not null)::text`)[0][0] === 'true';
export const CLIENTE_TARIFA_RESIDUO = hasOldClientTariffs
  ? 'cliente_tarifa_residuo'
  : `(select ct.*, ct.tariff_id as tarifa_residuo_id from client_tariffs ct
      join tariffs t on t.id = ct.tariff_id where t.basis = 'ITEM_UNIT')`;
export const CLIENTE_TARIFA_VEHICULO = hasOldClientTariffs
  ? 'cliente_tarifa_vehiculo'
  : `(select ct.*, ct.tariff_id as tarifa_vehiculo_id from client_tariffs ct
      join tariffs t on t.id = ct.tariff_id where t.basis = 'VEHICLE_TYPE')`;

export const ORG = '01a17f12-f80d-7a94-9db6-7aa0f21f1ce5';
export const ADMIN = { email: 'qa.estandar@local.test', password: 'Estandar#2026x' };

/** Fecha AAAA-MM-DD a n días de hoy (UTC). */
export function day(n = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Igual para el historial desde D6.4: cliente_tarifa_generacion y cliente_tarifa_version, o su equivalente desde
// client_tariff_generations y client_tariff_versions con las columnas de antes.
const hasOldHistory = sql(`select (to_regclass('cliente_tarifa_version') is not null)::text`)[0][0] === 'true';
export const CLIENTE_TARIFA_GENERACION = hasOldHistory
  ? 'cliente_tarifa_generacion'
  : `(select g.*, g.order_id as waste_request_id, g.pending_items as pendientes from client_tariff_generations g)`;
export const CLIENTE_TARIFA_VERSION = hasOldHistory
  ? 'cliente_tarifa_version'
  : `(select v.*, v.generation_id as generacion_id,
        (case t.basis when 'ITEM_UNIT' then 'RESIDUO' else 'VEHICULO' end) as tipo,
        (case when t.basis = 'ITEM_UNIT' then v.tariff_id end) as tarifa_residuo_id,
        (case when t.basis = 'VEHICLE_TYPE' then v.tariff_id end) as tarifa_vehiculo_id,
        (case when t.basis = 'ITEM_UNIT' then v.client_tariff_id end) as cliente_tarifa_residuo_id,
        (case when t.basis = 'VEHICLE_TYPE' then v.client_tariff_id end) as cliente_tarifa_vehiculo_id,
        v.list_value as valor_lista, v.negotiated_value as valor_negociado, v.agreed_value as valor_acordado
      from client_tariff_versions v join tariffs t on t.id = v.tariff_id)`;

const hasOldAxles = sql(`select (to_regclass('configuracion_ejes') is not null)::text`)[0][0] === 'true';
export const CONFIGURACION_EJES = hasOldAxles
  ? 'configuracion_ejes'
  : `(select a.*, a.designation as designacion from axle_configurations a)`;
