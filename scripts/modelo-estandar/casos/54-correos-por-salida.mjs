// W5c: una salida manual del flujo manda un correo configurable. Usa un flujo de prueba de BIOGER que no es
// el de por defecto (PRUEBA_W5C) con un correo en "Volver a cotización"; toma la salida por la API, mira la
// bandeja (workflow_effect_outbox) y el correo en Mailpit (MAILPIT_URL, por defecto http://localhost:8025).
import { login, call, sql, ORG, ADMIN, setOrderStatus } from './lib.mjs';

const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const FIXED = 'casos.w5c@local.test';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const one = (query) => sql(query)[0]?.[0];
const msg = (r) => JSON.stringify(r.body?.message ?? r.body?.error ?? '').slice(0, 200);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const admin = await login(ADMIN.email, ADMIN.password, ORG);

const effectParams = JSON.stringify({
  to: { roles: ['admin'], emails: [FIXED] },
  subject: 'Caso W5c {folio}: {accion}',
  body: 'La solicitud {folio} de {cliente} pasó de {etapa_anterior} a {etapa}.\n\nMotivo: {motivo}\n\n{empresa}',
}).replace(/'/g, "''");

sql(`do $$
declare org uuid := '${ORG}'; src uuid; wf uuid; ver uuid;
begin
  if exists (select 1 from workflows where organization_id = org and code = 'PRUEBA_W5C') then return; end if;
  select v.id into src from workflow_versions v join workflows w on w.id = v.workflow_id
    where w.organization_id = org and w.entity_type = 'ORDER' and w.is_default and v.status = 'PUBLISHED';
  insert into workflows (organization_id, entity_type, code, name, is_default, is_active, updated_at)
    values (org, 'ORDER', 'PRUEBA_W5C', 'Prueba W5c (casos)', false, false, now()) returning id into wf;
  insert into workflow_versions (organization_id, workflow_id, version, updated_at) values (org, wf, 1, now()) returning id into ver;
  insert into workflow_states (organization_id, version_id, code, name, client_name, category, color, position, is_initial, is_final)
    select organization_id, ver, code, name, client_name, category, color, position, is_initial, is_final from workflow_states where version_id = src;
  insert into workflow_state_requirements (organization_id, version_id, state_code, code, kind, check_key, params, label, permission, position)
    select organization_id, ver, state_code, code, kind, check_key, params, label, permission, position from workflow_state_requirements where version_id = src;
  insert into workflow_transitions (organization_id, version_id, from_code, action, to_code, label, trigger, permission, priority, requires_reason, allows_loop)
    select organization_id, ver, from_code, action, to_code, label, trigger, permission, priority, requires_reason, allows_loop from workflow_transitions where version_id = src;
  insert into workflow_transition_requirements (organization_id, version_id, transition_id, requirement_id)
    select t2.organization_id, ver, t2.id, r2.id from workflow_transition_requirements tr
      join workflow_transitions t on t.id = tr.transition_id
      join workflow_state_requirements r on r.id = tr.requirement_id
      join workflow_transitions t2 on t2.version_id = ver and t2.from_code is not distinct from t.from_code and t2.action = t.action and t2.priority = t.priority
      join workflow_state_requirements r2 on r2.version_id = ver and r2.state_code = r.state_code and r2.code = r.code
    where tr.version_id = src;
  insert into workflow_transition_conditions (organization_id, transition_id, check_key, params, negate, position)
    select c.organization_id, t2.id, c.check_key, c.params, c.negate, c.position from workflow_transition_conditions c
      join workflow_transitions t on t.id = c.transition_id
      join workflow_transitions t2 on t2.version_id = ver and t2.from_code is not distinct from t.from_code and t2.action = t.action and t2.priority = t.priority
    where t.version_id = src;
  insert into workflow_transition_effects (organization_id, transition_id, effect_key, params, position)
    select org, t.id, 'send-email', '${effectParams}'::jsonb, 0 from workflow_transitions t
    where t.version_id = ver and t.from_code = 'PROGRAMADA' and t.action = 'BACK_TO_QUOTE';
  update workflow_versions set status = 'PUBLISHED', published_at = now(), updated_at = now() where id = ver;
end $$`);

const testVersion = one(`select v.id from workflow_versions v join workflows w on w.id = v.workflow_id
  where w.organization_id = '${ORG}' and w.code = 'PRUEBA_W5C' and v.status = 'PUBLISHED'`);
const defaultVersion = one(`select v.id from workflow_versions v join workflows w on w.id = v.workflow_id
  where w.organization_id = '${ORG}' and w.is_default and w.entity_type = 'ORDER' and v.status = 'PUBLISHED'`);
check(
  'El flujo de prueba tiene un correo en "Volver a cotización"',
  one(`select count(*) from workflow_transition_effects e join workflow_transitions t on t.id = e.transition_id
    where t.version_id = '${testVersion}' and t.action = 'BACK_TO_QUOTE'`) === '1',
);

const [row] = sql(`select o.id, o.status, o.folio from orders o
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.status = 'PROGRAMADA' and o.pendiente_de_programacion
  order by o.folio desc limit 1`) ?? [];
if (!row) {
  check('Hay una solicitud programada sin servicios para probar', false);
} else {
  const [orderId, before, folio] = row;
  try {
    sql(`update orders set workflow_version_id = '${testVersion}' where id = '${orderId}'`);
    const moved = await call(admin, 'POST', `orders/${orderId}/transitions`, { action: 'BACK_TO_QUOTE', reason: 'Prueba de correo W5c' });
    check('Tomar la salida responde bien', moved.ok, `${moved.status} ${msg(moved)}`);
    const [outbox] = sql(`select b.id, b.status, b.effect_key, c.action, c.to_status from workflow_effect_outbox b
      join order_status_changes c on c.id = b.status_change_id
      where b.order_id = '${orderId}' order by b.created_at desc limit 1`);
    check(
      'El cambio deja el correo en la bandeja, ligado a la fila del historial',
      outbox?.[2] === 'send-email' && outbox?.[3] === 'BACK_TO_QUOTE' && outbox?.[4] === 'PENDIENTE_COTIZACION',
      JSON.stringify(outbox),
    );
    let status = outbox?.[1];
    for (let i = 0; i < 20 && status === 'PENDING'; i++) {
      await wait(1000);
      status = one(`select status from workflow_effect_outbox where id = '${outbox[0]}'`);
    }
    const recipients = one(`select array_to_string(recipients, ',') from workflow_effect_outbox where id = '${outbox?.[0]}'`) ?? '';
    check('El despachador lo marca enviado', status === 'SENT', `${status} ${one(`select coalesce(last_error, '') from workflow_effect_outbox where id = '${outbox?.[0]}'`)}`);
    check(
      'Va al correo fijo y a los miembros con rol admin',
      recipients.includes(FIXED) && recipients.includes(ADMIN.email),
      recipients,
    );
    let found = null;
    for (let i = 0; i < 15 && !found; i++) {
      const search = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`subject:"Caso W5c ${folio}"`)}`).then((r) => r.json()).catch(() => null);
      found = search?.messages?.[0] ?? null;
      if (!found) await wait(1000);
    }
    check('El correo llega a Mailpit con las variables reemplazadas', !!found, found ? found.Subject : 'no llegó');
    if (found) {
      const full = await fetch(`${MAILPIT}/api/v1/message/${found.ID}`).then((r) => r.json());
      check(
        'El texto trae etapas y motivo, sin llaves sin reemplazar',
        full.Text.includes('Programada') && full.Text.includes('Prueba de correo W5c') && !/\{[a-z_]+\}/.test(full.Text),
        full.Text.split('\n').slice(0, 4).join(' | '),
      );
    }
    const plain = await call(admin, 'POST', `orders/${orderId}/transitions`, { action: 'CLOSE', reason: 'Cierre de prueba W5c' });
    const extra = one(`select count(*) from workflow_effect_outbox b join order_status_changes c on c.id = b.status_change_id
      where b.order_id = '${orderId}' and c.action = 'CLOSE'`);
    check('Una salida sin correo no escribe en la bandeja', plain.ok && extra === '0', `${plain.status} ${msg(plain)} ${extra}`);
  } finally {
    sql(`update orders set workflow_version_id = '${defaultVersion}' where id = '${orderId}'`);
    setOrderStatus(orderId, before);
  }
  check('La solicitud vuelve a su flujo y su estado', one(`select status || '#' || workflow_version_id from orders where id = '${orderId}'`) === `${before}#${defaultVersion}`);
}

const terew = one(`select id from organization where slug ilike '%terew%' or name ilike '%terew%' limit 1`);
const other = await login(ADMIN.email, ADMIN.password, terew);
const [workflow] = (await call(other, 'GET', 'workflows')).body.data;
for (const version of workflow.versions) {
  if (version.status === 'DRAFT') await call(other, 'DELETE', `workflows/versions/${version.id}`);
}
const draft = (await call(other, 'POST', `workflows/${workflow.id}/draft`, { from: 'PUBLISHED' })).body.data;
const definition = structuredClone(draft.definition);
for (const t of definition.transitions) {
  if (t.action === 'QUOTE_SEND') t.effects = [{ kind: 'send-email', to: { client: true }, subject: 'x', body: 'y' }];
}
await call(other, 'PUT', `workflows/versions/${draft.id}`, { definition, layout: null });
const validation = await call(other, 'POST', `workflows/versions/${draft.id}/validate`, {});
check(
  'El validador no deja un correo en una acción con pantalla propia',
  (validation.body?.data?.issues ?? []).some((issue) => issue.code === 'effect-not-allowed'),
);
const badMail = structuredClone(draft.definition);
badMail.transitions.find((t) => t.from === 'PROGRAMADA' && t.action === 'BACK_TO_QUOTE').effects = [
  { kind: 'send-email', to: { emails: ['no-es-correo'] }, subject: 'x', body: 'y' },
];
const badSave = await call(other, 'PUT', `workflows/versions/${draft.id}`, { definition: badMail, layout: null });
check('Un correo fijo mal escrito se rechaza al guardar', [400, 422].includes(badSave.status), `${badSave.status} ${msg(badSave)}`);
await call(other, 'DELETE', `workflows/versions/${draft.id}`);

const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} comprobaciones correctas`);
process.exit(passed === results.length ? 0 : 1);
