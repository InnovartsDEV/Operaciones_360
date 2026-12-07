// C4 · Servicios POM y YMS que se prenden uno a uno sin bloquearse entre sí. Apaga y prende servicios en BIOGER
// durante la prueba y restaura los originales al final. USE_TE=1 prueba también la invitación automática al portal
// al enviar una cotización (necesita el motor de plantillas).
import { login, call, sql, ORG, ADMIN, day } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const first = (query) => sql(query)[0]?.[0] ?? null;
const stamp = Date.now().toString().slice(-6);
const USE_TE = process.env.USE_TE === '1';
const PORTAL_EMAIL = 'qa+portal-garcia@bioger.test';

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const original = (await call(bioger, 'GET', 'organization/modules')).data.modules;
const setModules = async (modules) => call(bioger, 'PUT', `admin/organizations/${ORG}/modules`, { modules });
const without = (...codes) => original.filter((code) => !codes.includes(code));

const sourceId = first(`
  select o.id from orders o
  join client_portal_accounts a on a.client_id = o.client_id join users u on u.id = a.user_id
  join clients c on c.id = o.client_id
  where u.email = '${PORTAL_EMAIL}' and o.organization_id = '${ORG}' and o.deleted_at is null and o.requires_transport and c.siesa_verified
  order by o.folio limit 1`);
const source = (await call(bioger, 'GET', `waste-requests/${sourceId}`)).data;
const firstItem = source.items.find((item) => item.tarifaResiduoId) ?? source.items[0];
const body = (extra = {}) => ({
  clientId: source.clientId,
  requesterDocumentTypeId: source.requesterDocumentTypeId,
  requesterDocumentNumber: source.requesterDocumentNumber,
  requesterRut: source.requesterRut,
  requesterName: source.requesterName,
  requesterEmail: source.requesterEmail,
  requesterPhone: source.requesterPhone,
  legalRepresentative: source.legalRepresentative ?? 'Representante C4',
  legalRepresentativeDocument: source.legalRepresentativeDocument ?? '1000000',
  legalRepresentativeDocumentPlace: source.legalRepresentativeDocumentPlace ?? 'Cali',
  isPublicUtility: false,
  contractType: source.contractType ?? 'PUNTUAL',
  requiresTransport: true,
  vehicleTypeId: source.vehicleTypeId,
  axleConfigurationId: source.axleConfigurationId,
  tarifaVehiculoId: source.tarifaVehiculoId,
  pickupAddress: source.pickupAddress ?? 'Calle 10 # 5-20',
  pickupDepartment: source.pickupDepartment,
  pickupCity: source.pickupCity,
  pickupStartDate: day(1),
  pickupWeekdays: [],
  observations: `Servicios C4 ${stamp}`,
  dataProcessingAccepted: true,
  paymentTerms: 'CONTADO',
  generatorIds: [],
  items: [{ wasteTypeId: firstItem.wasteTypeId, approximateQuantity: 2, measurementUnitId: firstItem.measurementUnitId, tarifaResiduoId: firstItem.tarifaResiduoId, treatmentId: firstItem.treatmentId, disposalSiteId: firstItem.disposalSiteId }],
  ...extra,
});
const created = [];
const createOrder = async () => {
  const res = await call(bioger, 'POST', 'waste-requests', body());
  if (res.data?.id) created.push(res.data.id);
  return res;
};

try {
  check('BIOGER tiene los servicios nuevos prendidos', ['ORDERS', 'QUOTES', 'CREDIT_CHECK', 'RECEIVING', 'CUSTOMER_PORTAL'].every((code) => original.includes(code)), original.join(','));

  const withPortal = await setModules(without('CUSTOMER_PORTAL'));
  check('Prender Cotización sin portal deja el portal prendido', withPortal.ok && withPortal.data.modules.includes('CUSTOMER_PORTAL'), JSON.stringify(withPortal.data?.modules));

  await setModules(without('ORDERS'));
  const noOrders = await call(bioger, 'GET', 'waste-requests');
  check('Sin Solicitudes, la lista de solicitudes responde 403', noOrders.status === 403, String(noOrders.status));
  const scheduleStill = await call(bioger, 'GET', 'fixed-routes');
  check('   y las rutas fijas siguen funcionando', scheduleStill.status === 200, String(scheduleStill.status));
  const vehiclesStill = await call(bioger, 'GET', 'vehicles');
  check('   y la flota sigue funcionando', vehiclesStill.ok, String(vehiclesStill.status));

  await setModules(original);
  const withCredit = await createOrder();
  check('Con Cartera y Siesa sin respuesta, la solicitud queda BLOQUEADA', withCredit.ok && withCredit.data.status === 'BLOQUEADA', withCredit.ok ? withCredit.data.status : `${withCredit.status} ${withCredit.body?.message}`);

  await setModules(without('CREDIT_CHECK'));
  const noCredit = await createOrder();
  check('Sin Cartera, la misma solicitud no se bloquea (no se consulta cartera)', noCredit.ok && noCredit.data.status !== 'BLOQUEADA' && noCredit.data.carteraCheckFailed !== true, noCredit.ok ? `${noCredit.data.status}, fallo de consulta ${noCredit.data.carteraCheckFailed}` : `${noCredit.status} ${noCredit.body?.message}`);

  await setModules(without('CREDIT_CHECK', 'QUOTES'));
  const noQuotes = await createOrder();
  sql(`update orders set status = 'PENDIENTE', pendiente_de_programacion = false where id = '${noQuotes.data?.id}'`);
  const toQuote = await call(bioger, 'PATCH', `waste-requests/${noQuotes.data?.id}/status`, { status: 'PENDIENTE_COTIZACION' });
  check('Sin Cotización, no se puede mandar a cotizar', toQuote.status === 400, `${toQuote.status} ${toQuote.body?.message ?? ''}`);
  const preview = await call(bioger, 'POST', `waste-requests/${noQuotes.data?.id}/quote/preview`, {});
  check('   ni previsualizar una cotización (403)', preview.status === 403, String(preview.status));
  const direct = await call(bioger, 'PATCH', `waste-requests/${noQuotes.data?.id}/status`, { status: 'PROGRAMADA' });
  check('   y de PENDIENTE pasa directo a PROGRAMADA, pendiente de programación', direct.ok && direct.data.status === 'PROGRAMADA' && direct.data.pendienteDeProgramacion === true, direct.ok ? `${direct.data.status} ${direct.data.pendienteDeProgramacion}` : `${direct.status} ${direct.body?.message}`);

  await setModules(without('QUOTES'));
  const blocked = await createOrder();
  sql(`update order_credit_checks set has_overdue = true, check_failed = false where order_id = '${blocked.data?.id}'`);
  const decision = await call(bioger, 'PATCH', `waste-requests/${blocked.data?.id}/cartera-decision`, { decision: 'APROBAR', reason: 'Prueba C4' });
  check('Sin Cotización, aprobar la cartera vencida deja la solicitud PROGRAMADA', decision.ok && decision.data.status === 'PROGRAMADA' && decision.data.pendienteDeProgramacion === true, decision.ok ? decision.data.status : `${decision.status} ${decision.body?.message}`);

  await setModules(original);
  const withQuotes = await createOrder();
  sql(`update orders set status = 'PENDIENTE', pendiente_de_programacion = false where id = '${withQuotes.data?.id}'`);
  const direct2 = await call(bioger, 'PATCH', `waste-requests/${withQuotes.data?.id}/status`, { status: 'PROGRAMADA', reason: 'Prueba C4' });
  check('Con Cotización, un pedido PENDIENTE no se salta la cotización', direct2.status === 400, `${direct2.status} ${direct2.body?.message ?? ''}`);

  await setModules(without('RECEIVING'));
  const noReceiving = await call(bioger, 'GET', 'delivery-proposals');
  check('Sin Citas de entrega, las propuestas de entrega responden 403', noReceiving.status === 403, String(noReceiving.status));
  await setModules(original);
  const withReceiving = await call(bioger, 'GET', 'delivery-proposals');
  check('   y con Citas vuelven a responder', withReceiving.ok, String(withReceiving.status));

  if (USE_TE) {
    const order = await createOrder();
    sql(`update order_credit_checks set has_overdue = false, check_failed = false where order_id = '${order.data?.id}'`);
    sql(`update orders set status = 'PENDIENTE_COTIZACION' where id = '${order.data?.id}'`);
    sql(`delete from client_portal_accounts where client_id = '${source.clientId}'`);
    const quote = await call(bioger, 'PATCH', `waste-requests/${order.data?.id}/quote`, {
      value: 150000,
      observations: 'Cotización C4',
      contract: {
        legalRepresentative: source.legalRepresentative ?? 'Representante C4',
        legalRepresentativeDocument: source.legalRepresentativeDocument ?? '1000000',
        legalRepresentativeDocumentPlace: source.legalRepresentativeDocumentPlace ?? 'Cali',
        durationMonths: 1,
        startDate: day(0),
        endDate: day(40),
      },
    });
    const accounts = first(`select count(*) from client_portal_accounts where client_id = '${source.clientId}'`);
    check('Cotizar a un cliente sin acceso al portal le crea el acceso (antes 409)', quote.ok && quote.data.status === 'COTIZADA' && accounts === '1', quote.ok ? `${quote.data.status}, cuentas ${accounts}` : `${quote.status} ${quote.body?.message}`);
  }
} catch (error) {
  check('Sin errores inesperados', false, String(error));
} finally {
  const restored = await setModules(original);
  check('Se restauran los servicios de BIOGER', restored.ok && JSON.stringify(restored.data?.modules) === JSON.stringify(original), JSON.stringify(restored.data?.modules));
  if (!first(`select count(*) from client_portal_accounts where client_id = '${source.clientId}'`) || first(`select count(*) from client_portal_accounts where client_id = '${source.clientId}'`) === '0') {
    sql(`insert into client_portal_accounts (organization_id, client_id, user_id)
      select '${ORG}', '${source.clientId}', u.id from users u where u.email = '${PORTAL_EMAIL}'`);
  }
}

if (created.length) {
  sql(`update trip_stops set status = 'CANCELADO' where order_id in ('${created.join("','")}') and status not in ('EJECUTADO', 'CANCELADO')`);
  sql(`update orders set deleted_at = now() where id in ('${created.join("','")}')`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
