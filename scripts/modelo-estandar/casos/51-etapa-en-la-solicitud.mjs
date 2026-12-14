// W4a: cada solicitud trae su etapa (workflowState) de su propia versión del flujo, GET /orders/workflow da las etapas
// del flujo por defecto, y el cambio manual de estado pregunta al flujo (salida que no existe y motivo obligatorio).
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const one = (query) => sql(query)[0]?.[0];
const msg = (r) => JSON.stringify(r.body?.message ?? r.body?.error ?? '').slice(0, 160);

const admin = await login(ADMIN.email, ADMIN.password, ORG);

const defaultVersion = one(`select v.id from workflow_versions v join workflows w on w.id = v.workflow_id
  where w.organization_id = '${ORG}' and w.is_default and w.entity_type = 'ORDER' and v.status = 'PUBLISHED'`);

const stages = await call(admin, 'GET', 'orders/workflow');
const states = stages.body?.data?.states ?? [];
check('GET /orders/workflow da la versión por defecto', stages.ok && stages.body.data.workflowVersionId === defaultVersion, `${stages.status}`);
const dbStates = sql(`select code, name, category::text, coalesce(color, '') from workflow_states where version_id = '${defaultVersion}' order by position`);
check(
  'Las etapas son las de la base, en orden',
  states.length === dbStates.length &&
    states.every((s, i) => s.code === dbStates[i][0] && s.name === dbStates[i][1] && s.category === dbStates[i][2] && (s.color ?? '') === dbStates[i][3]),
  `${states.length} etapas`,
);
check('Una sola etapa final: RECHAZADA', states.filter((s) => s.isFinal).map((s) => s.code).join() === 'RECHAZADA');

const list = await call(admin, 'GET', 'orders?limit=100');
const rows = list.body?.data?.data ?? list.body?.data?.items ?? [];
const byCode = new Map(states.map((s) => [s.code, s]));
check(
  'Cada solicitud de la lista trae la etapa de su estado',
  rows.length > 0 && rows.every((o) => o.workflowState?.code === o.status && o.workflowState.category === byCode.get(o.status)?.category),
  `${rows.length} solicitudes`,
);

sql(`do $$
declare org uuid := '${ORG}'; src uuid := '${defaultVersion}'; wf uuid; ver uuid;
begin
  if exists (select 1 from workflows where organization_id = org and code = 'PRUEBA_W4A_ETAPA') then return; end if;
  insert into workflows (organization_id, entity_type, code, name, is_default, is_active, updated_at)
    values (org, 'ORDER', 'PRUEBA_W4A_ETAPA', 'Prueba W4a (casos)', false, false, now()) returning id into wf;
  insert into workflow_versions (organization_id, workflow_id, version, updated_at) values (org, wf, 1, now()) returning id into ver;
  insert into workflow_states (organization_id, version_id, code, name, client_name, category, color, position, is_initial, is_final)
    select organization_id, ver, code,
      case when code = 'BLOQUEADA' then 'En revisión (prueba W4a)' else name end,
      case when code = 'BLOQUEADA' then 'Recibida' else client_name end,
      category, color, position, is_initial, is_final
    from workflow_states where version_id = src;
  update workflow_versions set status = 'PUBLISHED', published_at = now(), updated_at = now() where id = ver;
end $$`);
const testVersion = one(`select v.id from workflow_versions v join workflows w on w.id = v.workflow_id
  where w.organization_id = '${ORG}' and w.code = 'PRUEBA_W4A_ETAPA' and v.status = 'PUBLISHED'`);

const pending = one(`select id from orders where organization_id = '${ORG}' and deleted_at is null and status = 'BLOQUEADA' order by folio desc limit 1`);
if (!pending) {
  check('Hay una solicitud BLOQUEADA para probar', false);
} else {
  sql(`update orders set workflow_version_id = '${testVersion}' where id = '${pending}'`);
  try {
    const detail = await call(admin, 'GET', `orders/${pending}`);
    const stage = detail.body?.data?.workflowState;
    check(
      'La etapa sale de la versión de la solicitud, no de la plantilla',
      stage?.name === 'En revisión (prueba W4a)' && stage?.clientName === 'Recibida' && stage?.category === 'BLOCKED',
      JSON.stringify(stage),
    );
  } finally {
    sql(`update orders set workflow_version_id = '${defaultVersion}' where id = '${pending}'`);
  }

  const noExit = await call(admin, 'PATCH', `orders/${pending}/status`, { status: 'EN_EJECUCION', reason: 'Prueba W4a' });
  check('Una salida que el flujo no tiene responde 400 con el mensaje de siempre', noExit.status === 400 && msg(noExit).includes('Transición de estado no permitida: BLOQUEADA → EN_EJECUCION.'), `${noExit.status} ${msg(noExit)}`);

  const noReason = await call(admin, 'PATCH', `orders/${pending}/status`, { status: 'PENDIENTE_COTIZACION' });
  check('Pasar a cotizar sin motivo responde 400 porque la salida del flujo lo pide', noReason.status === 400 && msg(noReason).includes('Debe indicar un motivo'), `${noReason.status} ${msg(noReason)}`);

  check('Ninguna de las dos cambió el estado', one(`select status from orders where id = '${pending}'`) === 'BLOQUEADA');
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
