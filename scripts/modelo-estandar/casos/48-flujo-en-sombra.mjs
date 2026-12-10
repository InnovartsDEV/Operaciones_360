// W2: el flujo de cada empresa corre en sombra al lado del código. Este caso provoca la revalidación con el ERP
// y el rechazo del cliente (las salidas que ningún otro caso recorre) y después lee el log de la API: cada lugar que cambia el estado
// debe haber dejado un "[Workflow] ok" y no debe haber diferencias, salvo las marcadas como esperadas (E20).
// Correrlo al final de los casos, con API_LOG apuntando al log de la API que los atendió.
import { readFileSync, existsSync } from 'node:fs';
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const original = (await call(bioger, 'GET', 'organization/modules')).data.modules;
const [row] = sql(`
  select o.id, o.status, o.pendiente_de_programacion, coalesce(o.status_reason, '') from orders o
  join clients c on c.id = o.client_id
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.status = 'PROGRAMADA' and c.siesa_verified
  order by o.folio limit 1`);
const [orderId, , pending, reason] = row ?? [];
check('Hay una solicitud programada de un cliente verificado para la prueba', !!orderId);

if (orderId) {
  try {
    sql(`update orders set status = 'PENDIENTE_CREACION_SIESA' where id = '${orderId}'`);
    const off = await call(bioger, 'PUT', `admin/organizations/${ORG}/modules`, {
      modules: original.filter((module) => module !== 'CREDIT_CHECK'),
    });
    check('Se apaga Cartera en BIOGER para revalidar sin el ERP', off.ok, JSON.stringify(off.body?.message ?? '').slice(0, 120));
    const revalidated = await call(bioger, 'PATCH', `orders/${orderId}/revalidate-client`);
    check(
      'Revalidar con el ERP lleva la solicitud a PROGRAMADA',
      revalidated.ok && revalidated.data?.status === 'PROGRAMADA',
      `${revalidated.status} ${revalidated.data?.status ?? JSON.stringify(revalidated.body?.message ?? '')}`,
    );
  } finally {
    await call(bioger, 'PUT', `admin/organizations/${ORG}/modules`, { modules: original });
    sql(`update orders set status = 'PROGRAMADA', pendiente_de_programacion = ${pending === 't'},
         status_reason = nullif('${reason.replaceAll("'", "''")}', '') where id = '${orderId}'`);
  }
  const restored = (await call(bioger, 'GET', 'organization/modules')).data.modules;
  check('BIOGER recupera sus servicios', JSON.stringify(restored) === JSON.stringify(original));
}

const PORTAL = { email: 'qa+portal-garcia@bioger.test', password: 'Estandar#2026x' };
const [quoted] = sql(`
  select o.id, coalesce(o.status_reason, ''), o.pendiente_de_programacion,
         (select count(*) from order_quotes q where q.order_id = o.id), coalesce((select q.responded_at::text from order_quotes q where q.order_id = o.id), '')
  from orders o
  join client_portal_accounts a on a.client_id = o.client_id join users u on u.id = a.user_id
  where u.email = '${PORTAL.email}' and o.organization_id = '${ORG}' and o.deleted_at is null and o.status = 'PROGRAMADA'
  order by o.folio limit 1`);
const [quotedId, quotedReason, quotedPending, hadQuote, respondedAt] = quoted ?? [];
check('Hay una solicitud programada del cliente del portal para la prueba', !!quotedId);
if (quotedId) {
  try {
    sql(`update orders set status = 'COTIZADA' where id = '${quotedId}'`);
    const portal = await login(PORTAL.email, PORTAL.password);
    const rejected = await call(portal, 'POST', `customer-portal/waste-requests/${quotedId}/respond`, {
      decision: 'RECHAZADA_CLIENTE',
      reason: 'Rechazo de prueba W2',
    });
    check(
      'El cliente rechaza la cotización desde el portal',
      rejected.ok && rejected.data?.status === 'RECHAZADA_CLIENTE',
      `${rejected.status} ${rejected.data?.status ?? JSON.stringify(rejected.body?.message ?? '')}`,
    );
  } finally {
    sql(`update orders set status = 'PROGRAMADA', pendiente_de_programacion = ${quotedPending === 't'},
         status_reason = nullif('${quotedReason.replaceAll("'", "''")}', '') where id = '${quotedId}'`);
    if (hadQuote === '0') sql(`delete from order_quotes where order_id = '${quotedId}'`);
    else sql(`update order_quotes set responded_at = ${respondedAt ? `'${respondedAt}'::timestamptz` : 'null'} where order_id = '${quotedId}'`);
  }
}

const logPath = process.env.API_LOG;
if (!logPath || !existsSync(logPath)) {
  check('API_LOG apunta al log de la API', false, String(logPath));
} else {
  await new Promise((resolve) => setTimeout(resolve, 500));
  const lines = readFileSync(logPath, 'utf8')
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split('\n')
    .filter((line) => line.includes('[Workflow]'));
  const ok = lines.filter((line) => line.includes('[Workflow] ok '));
  const expected = lines.filter((line) => line.includes('[Workflow] diferencia esperada'));
  const differences = lines.filter((line) => line.includes('[Workflow] diferencia ') && !line.includes('esperada'));
  const errors = lines.filter((line) => line.includes('[Workflow] error'));
  console.log(`  [Workflow]: ${ok.length} ok, ${expected.length} esperadas (E20), ${differences.length} diferencias, ${errors.length} errores`);
  for (const line of [...differences, ...errors].slice(0, 15)) console.log(`    ${line.slice(line.indexOf('[Workflow]'))}`);
  check('Ninguna diferencia entre el código y el flujo', differences.length === 0, String(differences.length));
  check('Ningún error de la sombra', errors.length === 0, String(errors.length));

  const seen = (pattern) => ok.some((line) => pattern.test(line));
  const places = [
    ['Registrar la solicitud', / SUBMIT \(entrada\)→/],
    ['Aprobar mora', / CREDIT_APPROVE BLOQUEADA→/],
    ['Rechazar por cartera o cambio manual a RECHAZADA', /→RECHAZADA \(/],
    ['Cambio manual de estado', / manual \w+→\w+ \(/],
    ['Aceptación del cliente', / CLIENT_ACCEPT COTIZADA→/],
    ['Rechazo del cliente', / CLIENT_REJECT COTIZADA→RECHAZADA_CLIENTE/],
    ['Revalidar con el ERP', / ERP_CLIENT_CREATED PENDIENTE_CREACION_SIESA→/],
    ['Cerrar', / CLOSE (PROGRAMADA|EN_EJECUCION)→CERRADA/],
  ];
  for (const [label, pattern] of places) check(`La sombra pasó por: ${label}`, seen(pattern));
  const local = [
    ['Enviar cotización', / QUOTE_SEND PENDIENTE_COTIZACION→COTIZADA/, 'necesita el motor de plantillas; la salida la prueba order-workflow-template.spec.ts'],
    ['Iniciar ejecución', / START_EXECUTION PROGRAMADA→EN_EJECUCION/, 'necesita finalizar un pesaje de una solicitud programada; el aviso lo prueba waste-request-progress.service.spec.ts'],
  ];
  for (const [label, pattern, reason] of local) {
    if (seen(pattern)) check(`La sombra pasó por: ${label}`, true);
    else console.log(`⚠ La sombra no pasó por: ${label} — ${reason}`);
  }
}

const failed = results.filter((value) => !value).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones en verde`);
process.exit(failed ? 1 : 0);
