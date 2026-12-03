import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const [[oldColumns]] = sql(`select count(*) from information_schema.columns where table_name = 'orders'
  and (column_name like 'cartera%' or column_name = 'credit_study_authorized')`);
check('orders ya no tiene columnas de cartera', oldColumns === '0', oldColumns);

const [[checked, missing]] = sql(`select count(*), count(*) filter (where c.order_id is null)
  from orders o left join order_credit_checks c on c.order_id = o.id where o.status = 'BLOQUEADA'`);
check('Cada solicitud bloqueada tiene su revisión de cartera', missing === '0', `${checked} bloqueadas, ${missing} sin revisión`);

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const [[orderId]] = sql(`select o.id from orders o join clients c on c.id = o.client_id
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.status in ('PENDIENTE', 'PENDIENTE_COTIZACION', 'BLOQUEADA') and c.siesa_verified
  order by o.created_at limit 1`);
const [[before]] = sql(`select status from orders where id = '${orderId}'`);
sql(`update orders set status = 'BLOQUEADA' where id = '${orderId}'`);
sql(`insert into order_credit_checks (order_id, has_overdue, check_failed, checked_at, updated_at) values ('${orderId}', true, false, now(), now())
  on conflict (order_id) do update set has_overdue = true, check_failed = false, overdue_approved = false, updated_at = now()`);
const blocked = await call(bioger, 'GET', `waste-requests/${orderId}`);
check('La API lee la deuda desde order_credit_checks', blocked.ok && blocked.data.carteraHasOverdue === true && blocked.data.carteraOverdueApproved === false && !('creditCheck' in blocked.data), `${blocked.status} ${blocked.data?.carteraHasOverdue}`);

const approved = await call(bioger, 'PATCH', `waste-requests/${orderId}/cartera-decision`, { decision: 'APROBAR', reason: 'Prueba S4' });
const [[status, flag]] = sql(`select o.status, c.overdue_approved from orders o join order_credit_checks c on c.order_id = o.id where o.id = '${orderId}'`);
check('Aprobar la deuda pasa a cotizar y lo registra en la revisión', approved.ok && status === 'PENDIENTE_COTIZACION' && flag === 't' && approved.data.carteraOverdueApproved === true, `${approved.status} ${status} ${flag} ${approved.ok ? '' : JSON.stringify(approved.body?.message)}`);
sql(`update orders set status = '${before}' where id = '${orderId}'`);

const [[none] = []] = sql(`select o.id from orders o where o.organization_id = '${ORG}' and o.deleted_at is null and not exists (select 1 from order_credit_checks c where c.order_id = o.id) limit 1`);
if (none) {
  const empty = await call(bioger, 'GET', `waste-requests/${none}`);
  check('Una solicitud sin revisión responde vacío', empty.ok && empty.data.carteraHasOverdue === null && empty.data.carteraOverdueApproved === false && empty.data.creditStudyAuthorized === false, String(empty.status));
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
