// W3b: el flujo decide. Prueba GET y POST /orders/:id/transitions (con Idempotency-Key), los requisitos manuales
// (POST y DELETE /orders/:id/requirements/:code) sobre un flujo de prueba de BIOGER que no es el de por defecto,
// E20 (sin decideCartera no se saca de BLOQUEADA una solicitud con mora) y E21 (asignar responsable no toca la fecha del estado).
import { login, call, sql, ORG, ADMIN, setOrderStatus } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const one = (query) => sql(query)[0]?.[0];
const msg = (r) => JSON.stringify(r.body?.message ?? r.body?.error ?? '').slice(0, 160);

const admin = await login(ADMIN.email, ADMIN.password, ORG);

sql(`do $$
declare org uuid := '${ORG}'; src uuid; wf uuid; ver uuid;
begin
  if exists (select 1 from workflows where organization_id = org and code = 'PRUEBA_W3B') then return; end if;
  select v.id into src from workflow_versions v join workflows w on w.id = v.workflow_id
    where w.organization_id = org and w.entity_type = 'ORDER' and w.is_default and v.status = 'PUBLISHED';
  insert into workflows (organization_id, entity_type, code, name, is_default, is_active, updated_at)
    values (org, 'ORDER', 'PRUEBA_W3B', 'Prueba W3b (casos)', false, false, now()) returning id into wf;
  insert into workflow_versions (organization_id, workflow_id, version, updated_at) values (org, wf, 1, now()) returning id into ver;
  insert into workflow_states (organization_id, version_id, code, name, client_name, category, color, position, is_initial, is_final)
    select organization_id, ver, code, name, client_name, category, color, position, is_initial, is_final from workflow_states where version_id = src;
  insert into workflow_state_requirements (organization_id, version_id, state_code, code, kind, check_key, params, label, permission, position)
    select organization_id, ver, state_code, code, kind, check_key, params, label, permission, position from workflow_state_requirements where version_id = src;
  insert into workflow_state_requirements (organization_id, version_id, state_code, code, kind, label, permission, position)
    values (org, ver, 'PENDIENTE', 'REVISADO', 'MANUAL', 'Revisado por el comercial', 'wasteRequest:update', 9);
  insert into workflow_transitions (organization_id, version_id, from_code, action, to_code, label, trigger, permission, priority, requires_reason, allows_loop)
    select organization_id, ver, from_code, action, to_code, label, trigger, permission, priority, requires_reason, allows_loop from workflow_transitions where version_id = src;
  insert into workflow_transition_requirements (organization_id, version_id, transition_id, requirement_id)
    select t2.organization_id, ver, t2.id, r2.id from workflow_transition_requirements tr
      join workflow_transitions t on t.id = tr.transition_id
      join workflow_state_requirements r on r.id = tr.requirement_id
      join workflow_transitions t2 on t2.version_id = ver and t2.from_code is not distinct from t.from_code and t2.action = t.action and t2.priority = t.priority
      join workflow_state_requirements r2 on r2.version_id = ver and r2.state_code = r.state_code and r2.code = r.code
    where tr.version_id = src;
  insert into workflow_transition_requirements (organization_id, version_id, transition_id, requirement_id)
    select org, ver, t.id, r.id from workflow_transitions t
      join workflow_state_requirements r on r.version_id = ver and r.state_code = 'PENDIENTE' and r.code = 'REVISADO'
    where t.version_id = ver and t.from_code = 'PENDIENTE' and t.action = 'BLOCK';
  insert into workflow_transition_conditions (organization_id, transition_id, check_key, params, negate, position)
    select c.organization_id, t2.id, c.check_key, c.params, c.negate, c.position from workflow_transition_conditions c
      join workflow_transitions t on t.id = c.transition_id
      join workflow_transitions t2 on t2.version_id = ver and t2.from_code is not distinct from t.from_code and t2.action = t.action and t2.priority = t.priority
    where t.version_id = src;
  update workflow_versions set status = 'PUBLISHED', published_at = now(), updated_at = now() where id = ver;
end $$`);
const testVersion = one(`select v.id from workflow_versions v join workflows w on w.id = v.workflow_id
  where w.organization_id = '${ORG}' and w.code = 'PRUEBA_W3B' and v.status = 'PUBLISHED'`);
const defaultVersion = one(`select v.id from workflow_versions v join workflows w on w.id = v.workflow_id
  where w.organization_id = '${ORG}' and w.is_default and w.entity_type = 'ORDER' and v.status = 'PUBLISHED'`);
check('Hay un flujo de prueba publicado con un requisito manual', !!testVersion && testVersion !== defaultVersion);

const [row] = sql(`select o.id, o.status, o.pendiente_de_programacion, coalesce(o.status_reason, '') from orders o
  join clients c on c.id = o.client_id
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.status = 'PROGRAMADA' and c.siesa_verified
  order by o.folio desc limit 1`);
const [orderId, before, pending, reason] = row ?? [];
check('Hay una solicitud programada para la prueba', !!orderId);

if (orderId && testVersion) {
  const restore = `pendiente_de_programacion = ${pending === 't'}, status_reason = nullif('${reason.replaceAll("'", "''")}', '')`;
  try {
    setOrderStatus(orderId, 'PENDIENTE', 'pendiente_de_programacion = false');
    sql(`update orders set workflow_version_id = '${testVersion}' where id = '${orderId}'`);

    const view = await call(admin, 'GET', `orders/${orderId}/transitions`);
    const revisado = view.data?.requirements?.find((r) => r.code === 'REVISADO');
    const block = view.data?.actions?.find((a) => a.action === 'BLOCK');
    check('GET transitions muestra la etapa, el requisito manual sin marcar y lo que le falta a Bloquear',
      view.ok && view.data.status === 'PENDIENTE' && revisado?.kind === 'MANUAL' && revisado?.met === false
        && block?.missing?.some((m) => m.code === 'REVISADO') && block?.allowed === true,
      view.ok ? JSON.stringify({ revisado, block }).slice(0, 200) : `${view.status} ${msg(view)}`);
    check('   y no ofrece acciones con su propio endpoint', view.ok && !view.data.actions.some((a) => ['QUOTE_SEND', 'CREDIT_APPROVE'].includes(a.action)));

    const blocked = await call(admin, 'POST', `orders/${orderId}/transitions`, { action: 'BLOCK', reason: 'Prueba W3b' });
    check('Bloquear sin el requisito manual responde 422 con lo que falta', blocked.status === 422 && /revisado/i.test(msg(blocked)), `${blocked.status} ${msg(blocked)}`);

    const marked = await call(admin, 'POST', `orders/${orderId}/requirements/REVISADO`, { note: 'Visto' });
    const markedReq = marked.data?.requirements?.find((r) => r.code === 'REVISADO');
    check('Marcar el requisito manual lo deja cumplido, con quién y la nota', marked.ok && markedReq?.met === true && !!markedReq?.checkedByUserId && markedReq?.note === 'Visto', `${marked.status} ${JSON.stringify(markedReq)}`);
    const again = await call(admin, 'POST', `orders/${orderId}/requirements/REVISADO`, {});
    check('   marcarlo otra vez no duplica', again.ok && one(`select count(*) from order_requirement_checks where order_id = '${orderId}' and revoked_at is null`) === '1');
    const unmarked = await call(admin, 'DELETE', `orders/${orderId}/requirements/REVISADO`);
    check('Quitar la marca lo deja sin cumplir', unmarked.ok && unmarked.data?.requirements?.find((r) => r.code === 'REVISADO')?.met === false, `${unmarked.status} ${msg(unmarked)}`);
    const auto = await call(admin, 'POST', `orders/${orderId}/requirements/CLIENTE_VERIFICADO`, {});
    check('Un requisito que calcula el sistema no se marca a mano (400)', auto.status === 400, `${auto.status} ${msg(auto)}`);
    const unknown = await call(admin, 'POST', `orders/${orderId}/requirements/NO_EXISTE`, {});
    check('Un requisito que no es de la etapa responde 404', unknown.status === 404, String(unknown.status));
    await call(admin, 'POST', `orders/${orderId}/requirements/REVISADO`, {});

    const key = `w3b-${Date.now()}`;
    const headers = { 'Idempotency-Key': key };
    const rowsBefore = Number(one(`select count(*) from order_status_changes where order_id = '${orderId}'`));
    const done = await call(admin, 'POST', `orders/${orderId}/transitions`, { action: 'BLOCK', reason: 'Prueba W3b' }, { headers });
    check('Con el requisito marcado, POST transitions bloquea la solicitud', done.ok && done.data?.status === 'BLOQUEADA', `${done.status} ${done.data?.status ?? msg(done)}`);
    const [hist] = sql(`select action, trigger, requirements_snapshot->>'REVISADO', (workflow_version_id = '${testVersion}')::text, idempotency_key
      from order_status_changes where order_id = '${orderId}' order by changed_at desc, id desc limit 1`);
    check('El historial guarda la acción, el disparador, la foto con el requisito manual y la versión del flujo',
      JSON.stringify(hist) === JSON.stringify(['BLOCK', 'MANUAL', 'true', 'true', key]), JSON.stringify(hist));
    const repeat = await call(admin, 'POST', `orders/${orderId}/transitions`, { action: 'BLOCK', reason: 'Prueba W3b' }, { headers });
    const rowsAfter = Number(one(`select count(*) from order_status_changes where order_id = '${orderId}'`));
    check('Repetir la llave devuelve la solicitud sin otro cambio', repeat.ok && repeat.data?.status === 'BLOQUEADA' && rowsAfter === rowsBefore + 1, `${repeat.status} ${rowsBefore} → ${rowsAfter}`);
    const view2 = await call(admin, 'GET', `orders/${orderId}/transitions`);
    check('Al entrar a otra etapa, la marca de la etapa anterior ya no cuenta', view2.ok && view2.data.status === 'BLOQUEADA' && !view2.data.requirements.some((r) => r.code === 'REVISADO'));

    const dedicated = await call(admin, 'POST', `orders/${orderId}/transitions`, { action: 'CREDIT_APPROVE', reason: 'Prueba W3b' });
    check('Una acción con su propio endpoint no se ejecuta por POST transitions (400)', dedicated.status === 400, `${dedicated.status} ${msg(dedicated)}`);
    const missing = await call(admin, 'POST', `orders/${orderId}/transitions`, { action: 'REQUOTE', reason: 'Prueba W3b' });
    check('Una acción que la etapa no tiene responde 400', missing.status === 400, `${missing.status} ${msg(missing)}`);
  } finally {
    sql(`delete from order_requirement_checks where order_id = '${orderId}'`);
    sql(`update orders set workflow_version_id = '${defaultVersion}' where id = '${orderId}'`);
    setOrderStatus(orderId, before, restore);
  }
  check('La solicitud vuelve a su flujo y su estado', one(`select status || '#' || workflow_version_id from orders where id = '${orderId}'`) === `${before}#${defaultVersion}`);
}

const ROLE = 'prueba_w3b';
const USER = { email: 'qa.w3b@local.test', username: 'qa_w3b', password: 'Estandar#2026x' };
if (one(`select count(*) from organization_role where organization_id = '${ORG}' and role = '${ROLE}'`) === '0') {
  const role = await call(admin, 'POST', 'auth/organization/create-role', { role: ROLE, permission: { wasteRequest: ['read', 'update'] } });
  check('Se crea un rol propio con solo leer y actualizar solicitudes', role.ok, `${role.status} ${msg(role)}`);
}
let memberId = one(`select m.id from member m join users u on u.id = m."userId" where m."organizationId" = '${ORG}' and u.email = '${USER.email}'`);
if (!memberId) {
  const created = await call(admin, 'POST', 'members/account', { name: 'QA W3b', username: USER.username, email: USER.email, role: ROLE });
  check('Se crea el usuario con ese rol', created.ok, `${created.status} ${msg(created)}`);
  memberId = one(`select m.id from member m join users u on u.id = m."userId" where m."organizationId" = '${ORG}' and u.email = '${USER.email}'`);
}
const pw = await call(admin, 'POST', `members/${memberId}/password`, { newPassword: USER.password });
check('Se le pone contraseña', pw.ok, `${pw.status} ${msg(pw)}`);
const limited = await login(USER.email, USER.password, ORG);

const [row2] = sql(`select o.id, o.status, o.pendiente_de_programacion, coalesce(o.status_reason, ''),
    coalesce((select has_overdue::text from order_credit_checks where order_id = o.id), 'null'),
    coalesce((select check_failed::text from order_credit_checks where order_id = o.id), 'null')
  from orders o join clients c on c.id = o.client_id
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.status = 'PROGRAMADA' and c.siesa_verified
  order by o.folio limit 1 offset 1`);
const [order2, before2, pending2, reason2, overdue2, failed2] = row2 ?? [];
if (order2) {
  const restore2 = `pendiente_de_programacion = ${pending2 === 't'}, status_reason = nullif('${reason2.replaceAll("'", "''")}', '')`;
  try {
    setOrderStatus(order2, 'BLOQUEADA');
    sql(`insert into order_credit_checks (order_id, has_overdue, check_failed, checked_at, updated_at) values ('${order2}', true, false, now(), now())
      on conflict (order_id) do update set has_overdue = true, check_failed = false, updated_at = now()`);
    const e20 = await call(limited, 'PATCH', `orders/${order2}/status`, { status: 'PENDIENTE_COTIZACION', reason: 'Prueba E20' });
    check('E20: sin decideCartera no se saca de BLOQUEADA una solicitud con mora (403)', e20.status === 403, `${e20.status} ${msg(e20)}`);
    const view = await call(limited, 'GET', `orders/${order2}/transitions`);
    check('   y GET transitions la muestra no permitida', view.ok && view.data.actions.some((a) => a.action === 'TO_QUOTE' && a.allowed === false), view.ok ? JSON.stringify(view.data.actions.map((a) => [a.action, a.allowed])) : String(view.status));
    sql(`update order_credit_checks set has_overdue = false where order_id = '${order2}'`);
    const clear = await call(limited, 'PATCH', `orders/${order2}/status`, { status: 'PENDIENTE_COTIZACION', reason: 'Prueba E20' });
    check('E20: sin mora le basta actualizar solicitudes', clear.ok && clear.data?.status === 'PENDIENTE_COTIZACION', `${clear.status} ${clear.data?.status ?? msg(clear)}`);
  } finally {
    if (overdue2 === 'null') sql(`delete from order_credit_checks where order_id = '${order2}'`);
    else sql(`update order_credit_checks set has_overdue = ${overdue2}, check_failed = ${failed2} where order_id = '${order2}'`);
    setOrderStatus(order2, before2, restore2);
  }

  const stamp = () => one(`select coalesce(status_changed_at::text, '') || '#' || coalesce(status_changed_by::text, '') from orders where id = '${order2}'`);
  const assigned = one(`select coalesce(assigned_member_id::text, '') from orders where id = '${order2}'`);
  const beforeStamp = stamp();
  const assign = await call(admin, 'PATCH', `orders/${order2}/assignee`, { assignedMemberId: assigned || null });
  check('E21: asignar responsable no cambia la fecha ni el autor del estado', assign.ok && stamp() === beforeStamp, `${assign.status} ${beforeStamp} → ${stamp()}`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
