// W3b: el flujo de cada empresa decide el estado. Este caso provoca la revalidación con el ERP y el rechazo del cliente
// (las salidas que ningún otro caso recorre) y después lee el historial: cada cambio hecho por la API desde CASOS_DESDE
// (por defecto, las últimas 6 horas) guarda la acción del flujo, quién la disparó y la foto de requisitos.
// Correrlo al final de los casos.
import { login, call, sql, ORG, ADMIN, setOrderStatus } from './lib.mjs';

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
    setOrderStatus(orderId, 'PENDIENTE_CREACION_SIESA');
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
    setOrderStatus(orderId, 'PROGRAMADA', `pendiente_de_programacion = ${pending === 't'},
         status_reason = nullif('${reason.replaceAll("'", "''")}', '')`);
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
    setOrderStatus(quotedId, 'COTIZADA');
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
    setOrderStatus(quotedId, 'PROGRAMADA', `pendiente_de_programacion = ${quotedPending === 't'},
         status_reason = nullif('${quotedReason.replaceAll("'", "''")}', '')`);
    if (hadQuote === '0') sql(`delete from order_quotes where order_id = '${quotedId}'`);
    else sql(`update order_quotes set responded_at = ${respondedAt ? `'${respondedAt}'::timestamptz` : 'null'} where order_id = '${quotedId}'`);
  }
}

const since = process.env.CASOS_DESDE ?? new Date(Date.now() - 6 * 3600 * 1000).toISOString();
const [[total, withoutAction, withoutSnapshot]] = sql(`select count(*), count(*) filter (where action is null),
    count(*) filter (where action is not null and action <> 'PRUEBA_SQL' and requirements_snapshot is null)
  from order_status_changes where created_at >= '${since}'`);
console.log(`  Historial desde ${since}: ${total} filas`);
check('Cada cambio de estado guarda su acción', withoutAction === '0', `${withoutAction} sin acción`);
check('Cada cambio de la API guarda la foto de requisitos', withoutSnapshot === '0', `${withoutSnapshot} sin foto`);
const actions = new Set(sql(`select distinct action from order_status_changes where created_at >= '${since}' and action is not null`).map((r) => r[0]));
const [[badTrigger]] = sql(`select count(*) from order_status_changes where created_at >= '${since}' and action is not null and action <> 'PRUEBA_SQL'
  and trigger is distinct from (case when action in ('SUBMIT', 'ERP_CLIENT_CREATED', 'START_EXECUTION') then 'SYSTEM'
    when action in ('CLIENT_ACCEPT', 'CLIENT_REJECT') then 'CLIENT' else 'MANUAL' end)::"WorkflowTrigger"`);
check('El disparador de cada fila corresponde a su acción', badTrigger === '0', badTrigger);
const places = [
  ['Registrar la solicitud', 'SUBMIT'],
  ['Aprobar mora', 'CREDIT_APPROVE'],
  ['Rechazar', 'REJECT'],
  ['Aceptación del cliente', 'CLIENT_ACCEPT'],
  ['Rechazo del cliente', 'CLIENT_REJECT'],
  ['Revalidar con el ERP', 'ERP_CLIENT_CREATED'],
  ['Cerrar', 'CLOSE'],
];
for (const [label, action] of places) check(`El flujo decidió: ${label}`, actions.has(action));
check('El flujo decidió al menos un cambio manual (REVIEW, BLOCK, TO_QUOTE, TO_SCHEDULING, BACK_TO_QUOTE o REQUOTE)',
  ['REVIEW', 'BLOCK', 'TO_QUOTE', 'TO_SCHEDULING', 'BACK_TO_QUOTE', 'REQUOTE'].some((action) => actions.has(action)));
const local = [
  ['Enviar cotización', 'QUOTE_SEND', 'necesita el motor de plantillas; la salida la prueba order-workflow-template.spec.ts'],
  ['Iniciar ejecución', 'START_EXECUTION', 'necesita finalizar un pesaje de una solicitud programada; lo prueba waste-request-progress.service.spec.ts'],
];
for (const [label, action, reason] of local) {
  if (actions.has(action)) check(`El flujo decidió: ${label}`, true);
  else console.log(`⚠ Sin recorrer: ${label} — ${reason}`);
}

const failed = results.filter((value) => !value).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones en verde`);
process.exit(failed ? 1 : 0);
