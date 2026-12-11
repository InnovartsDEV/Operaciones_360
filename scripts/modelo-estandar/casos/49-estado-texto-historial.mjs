// W3a: el estado de la solicitud es texto con llave a la etapa de su versión de flujo, y el historial lo escribe la API
// (ya no hay trigger). Comprueba la llave, la fila que deja un cambio manual y la cabecera Idempotency-Key de PATCH status.
import { login, call, sql, ORG, ADMIN, setOrderStatus } from './lib.mjs';
import { execFileSync } from 'node:child_process';
import { ROOT } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const one = (query) => sql(query)[0]?.[0];

function sqlFails(query) {
  try {
    execFileSync(
      'docker',
      ['compose', 'exec', '-T', 'postgres-estandar', 'psql', '-U', 'estandar', '-d', process.env.CASOS_DB ?? 'estandar', '-v', 'ON_ERROR_STOP=1', '-tA', '-c', query],
      { cwd: ROOT, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, MSYS_NO_PATHCONV: '1' } },
    );
    return '';
  } catch (error) {
    return String(error.stderr ?? error.message);
  }
}

check('El enum WasteRequestStatus ya no existe', one(`select count(*) from pg_type where typname = 'WasteRequestStatus'`) === '0');
check('orders.status es texto', one(`select data_type from information_schema.columns where table_name = 'orders' and column_name = 'status'`) === 'text');
check('No queda el trigger del historial', one(`select count(*) from pg_trigger where tgname like 'orders_status_changes_%'`) === '0');
check('Ninguna solicitud sin versión de flujo', one(`select count(*) from orders where workflow_version_id is null`) === '0');
check('Ninguna fila del historial sin versión de flujo', one(`select count(*) from order_status_changes where workflow_version_id is null`) === '0');

const [row] = sql(`select o.id, o.status, o.pendiente_de_programacion, coalesce(o.status_reason, '') from orders o
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.status = 'PROGRAMADA'
  order by o.folio limit 1`);
const [orderId, before, pending, reason] = row ?? [];
check('Hay una solicitud programada para la prueba', !!orderId);

if (orderId) {
  check(
    'La base rechaza un estado que no es etapa del flujo de la solicitud',
    /orders_workflow_version_id_status_fkey/.test(sqlFails(`update orders set status = 'NO_EXISTE' where id = '${orderId}'`)),
  );

  const bioger = await login(ADMIN.email, ADMIN.password, ORG);
  const key = `w3a-${Date.now()}`;
  try {
    setOrderStatus(orderId, 'PENDIENTE', `pendiente_de_programacion = false`);
    const rowsBefore = Number(one(`select count(*) from order_status_changes where order_id = '${orderId}'`));
    const headers = { 'Idempotency-Key': key };
    const first = await call(bioger, 'PATCH', `orders/${orderId}/status`, { status: 'BLOQUEADA', reason: 'Prueba W3a' }, { headers });
    check('El cambio manual responde con la solicitud bloqueada', first.ok && first.data?.status === 'BLOQUEADA', `${first.status} ${first.data?.status ?? JSON.stringify(first.body?.message ?? '')}`);
    const [change] = sql(`select from_status, to_status, reason, (changed_by_user_id is not null)::text, idempotency_key,
        (workflow_version_id = (select workflow_version_id from orders where id = '${orderId}'))::text
      from order_status_changes where order_id = '${orderId}' order by changed_at desc, id desc limit 1`);
    check(
      'La API deja la fila del historial con usuario, motivo, llave y versión',
      JSON.stringify(change) === JSON.stringify(['PENDIENTE', 'BLOQUEADA', 'Prueba W3a', 'true', key, 'true']),
      JSON.stringify(change),
    );

    const again = await call(bioger, 'PATCH', `orders/${orderId}/status`, { status: 'BLOQUEADA', reason: 'Prueba W3a' }, { headers });
    check('Repetir la misma llave responde la solicitud sin error', again.ok && again.data?.status === 'BLOQUEADA', `${again.status} ${JSON.stringify(again.body?.message ?? '')}`);
    const rowsAfter = Number(one(`select count(*) from order_status_changes where order_id = '${orderId}'`));
    check('   y no agrega otra fila al historial', rowsAfter === rowsBefore + 1, `${rowsBefore} → ${rowsAfter}`);

    const stale = await call(bioger, 'PATCH', `orders/${orderId}/status`, { status: 'BLOQUEADA', reason: 'Otra llave' }, { headers: { 'Idempotency-Key': `${key}-b` } });
    check('Otra llave sobre la misma transición ya hecha no se permite (400)', stale.status === 400, `${stale.status} ${JSON.stringify(stale.body?.message ?? '')}`);

    const long = await call(bioger, 'PATCH', `orders/${orderId}/status`, { status: 'CERRADA', reason: 'Prueba W3a' }, { headers: { 'Idempotency-Key': 'x'.repeat(201) } });
    check('Una llave de más de 200 caracteres responde 400', long.status === 400, String(long.status));
  } finally {
    setOrderStatus(orderId, before, `pendiente_de_programacion = ${pending === 't'}, status_reason = nullif('${reason.replaceAll("'", "''")}', '')`);
  }
  check('La solicitud vuelve a su estado', one(`select status from orders where id = '${orderId}'`) === before);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
