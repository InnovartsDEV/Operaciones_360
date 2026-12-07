// Flujo de estados de una solicitud sin WASTE, de punta a punta, con lugar de entrega como destino de la programación
// y edición rechazada cuando la copia del formulario quedó vieja. Apaga WASTE en BIOGER y lo restaura al final.
// Llegar a COTIZADA exige el motor de plantillas: si no responde, se pone COTIZADA por SQL (como casos/23).
import { login, call, sql, ORG, ADMIN, day, API } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const stamp = Date.now().toString().slice(-6);
const PORTAL = { email: 'qa+portal-garcia@bioger.test', password: 'Estandar#2026x' };
const DRIVER = { email: 'conductor.a@local.test', password: 'Estandar#2026x' };
const USE_TE = process.env.USE_TE === '1';
const KEEP = process.env.KEEP === '1';
const first = (rows) => rows[0]?.[0] ?? null;

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const original = (await call(bioger, 'GET', 'organization/modules')).data.modules;

const [[sourceId]] = sql(`
  select o.id from orders o
  join client_portal_accounts a on a.client_id = o.client_id join users u on u.id = a.user_id
  join clients c on c.id = o.client_id
  where u.email = '${PORTAL.email}' and o.organization_id = '${ORG}' and o.deleted_at is null and o.requires_transport and c.siesa_verified
  order by o.folio limit 1`);
const source = (await call(bioger, 'GET', `waste-requests/${sourceId}`)).data;
const firstItem = source.items.find((item) => item.tarifaResiduoId) ?? source.items[0];
const driverId = first(sql(`select d.id from drivers d join users u on u.id = d.user_id where u.email = '${DRIVER.email}'`));
const vehicleId = first(sql(`
  select v.id from vehicles v
  where v.organization_id = '${ORG}' and v.client_id is null and v.is_active and v.deleted_at is null
    and v.vehicle_type_id = '${source.vehicleTypeId}'
    and exists (select 1 from vehicle_assignments va where va.vehicle_id = v.id and va.driver_id = '${driverId}' and va.is_active and va.deleted_at is null)
  order by v.plate limit 1`));
const anyVehicleId = vehicleId ?? first(sql(`select v.id from vehicles v where v.organization_id = '${ORG}' and v.client_id is null and v.is_active and v.deleted_at is null and v.vehicle_type_id = '${source.vehicleTypeId}' order by v.plate limit 1`));

const body = (extra = {}) => ({
  clientId: source.clientId,
  requesterDocumentTypeId: source.requesterDocumentTypeId,
  requesterDocumentNumber: source.requesterDocumentNumber,
  requesterRut: source.requesterRut,
  requesterName: source.requesterName,
  requesterEmail: source.requesterEmail,
  requesterPhone: source.requesterPhone,
  legalRepresentative: source.legalRepresentative ?? 'Representante F40',
  legalRepresentativeDocument: source.legalRepresentativeDocument ?? '1000000',
  legalRepresentativeDocumentPlace: source.legalRepresentativeDocumentPlace ?? 'Cali',
  isPublicUtility: false,
  requiresTransport: true,
  vehicleTypeId: source.vehicleTypeId,
  axleConfigurationId: source.axleConfigurationId,
  tarifaVehiculoId: source.tarifaVehiculoId,
  pickupAddress: source.pickupAddress ?? 'Calle 10 # 5-20',
  pickupDepartment: source.pickupDepartment,
  pickupCity: source.pickupCity,
  pickupLat: 3.4516,
  pickupLng: -76.532,
  pickupStartDate: day(1),
  pickupWeekdays: [],
  observations: `Flujo de estados F40 ${stamp}`,
  dataProcessingAccepted: true,
  paymentTerms: 'CONTADO',
  generatorIds: [],
  items: [{ wasteTypeId: firstItem.wasteTypeId, approximateQuantity: 2, measurementUnitId: firstItem.measurementUnitId, tarifaResiduoId: firstItem.tarifaResiduoId }],
  dropoffAddress: 'Bodega F40, Carrera 1 # 2-3',
  dropoffDepartment: source.pickupDepartment,
  dropoffCity: source.pickupCity,
  dropoffLat: 3.4,
  dropoffLng: -76.5,
  ...extra,
});

let orderId = null;
const statusOf = async () => (await call(bioger, 'GET', `waste-requests/${orderId}`)).data;
try {
  const off = await call(bioger, 'PUT', `admin/organizations/${ORG}/modules`, { modules: original.filter((m) => m !== 'WASTE') });
  check('Se apaga WASTE en BIOGER', off.ok);

  const created = await call(bioger, 'POST', 'waste-requests', body());
  orderId = created.data?.id ?? null;
  check('1. Crea la solicitud con lugar de entrega', created.ok, created.ok ? created.data.status : JSON.stringify(created.body).slice(0, 300));
  if (!orderId) throw new Error('sin solicitud');
  let order = created.data;
  check('   entra como PENDIENTE o BLOQUEADA', ['PENDIENTE', 'BLOQUEADA'].includes(order.status), order.status);

  const opened = order.updatedAt;
  const { clientId: _c, ...editBody } = body({ observations: `Editada F40 ${stamp}` });
  const firstEdit = await call(bioger, 'PATCH', `waste-requests/${orderId}`, { ...editBody, expectedUpdatedAt: opened });
  check('2. Editar con la copia vigente guarda', firstEdit.ok, firstEdit.ok ? '' : `${firstEdit.status} ${firstEdit.body?.message}`);
  const stale = await call(bioger, 'PATCH', `waste-requests/${orderId}`, { ...editBody, observations: 'Pisaría datos', expectedUpdatedAt: opened });
  check('   editar con una copia vieja responde 409', stale.status === 409 && String(stale.body?.message ?? '').includes('Recarga'), `${stale.status} ${stale.body?.message ?? ''}`);
  const [[observations]] = sql(`select observations from orders where id = '${orderId}'`);
  check('   la copia vieja no pisó los datos', observations === `Editada F40 ${stamp}`, observations);
  const legacy = await call(bioger, 'PATCH', `waste-requests/${orderId}`, editBody);
  check('   sin expectedUpdatedAt (portal y clientes viejos) sigue guardando', legacy.ok, legacy.ok ? '' : `${legacy.status}`);

  order = await statusOf();
  if (order.status === 'BLOQUEADA') {
    const decision = order.carteraHasOverdue
      ? await call(bioger, 'PATCH', `waste-requests/${orderId}/cartera-decision`, { decision: 'APROBAR', reason: 'Prueba F40' })
      : await call(bioger, 'PATCH', `waste-requests/${orderId}/status`, { status: 'PENDIENTE_COTIZACION', reason: 'Prueba F40' });
    check('3. BLOQUEADA pasa a PENDIENTE_COTIZACION', decision.ok && decision.data.status === 'PENDIENTE_COTIZACION', decision.ok ? decision.data.status : `${decision.status} ${decision.body?.message}`);
  } else {
    const moved = await call(bioger, 'PATCH', `waste-requests/${orderId}/status`, { status: 'PENDIENTE_COTIZACION', reason: 'Prueba F40' });
    check('3. PENDIENTE pasa a PENDIENTE_COTIZACION', moved.ok && moved.data.status === 'PENDIENTE_COTIZACION', moved.ok ? moved.data.status : `${moved.status} ${moved.body?.message}`);
  }

  const forbidden = await call(bioger, 'PATCH', `waste-requests/${orderId}/status`, { status: 'COTIZADA' });
  check('   COTIZADA no se pone a mano', forbidden.status === 400 || forbidden.status === 409, String(forbidden.status));

  if (USE_TE) {
    const quote = await call(bioger, 'PATCH', `waste-requests/${orderId}/quote`, {
      value: 150000,
      observations: 'Cotización F40',
      contract: {
        legalRepresentative: source.legalRepresentative ?? 'Representante F40',
        legalRepresentativeDocument: source.legalRepresentativeDocument ?? '1000000',
        legalRepresentativeDocumentPlace: source.legalRepresentativeDocumentPlace ?? 'Cali',
        durationMonths: 1,
        startDate: day(0),
        endDate: day(40),
      },
    });
    const docs = sql(`select document_kind, template_code from order_documents where order_id = '${orderId}' and external_document_id is not null order by document_kind`);
    check('   guarda la cotización y el contrato generados', docs.some((d) => d[0] === 'COTIZACION') && docs.some((d) => d[0] === 'CONTRATO'), JSON.stringify(docs));
    check('4. Genera cotización y contrato en el motor de plantillas', quote.ok && quote.data.status === 'COTIZADA', quote.ok ? quote.data.status : `${quote.status} ${quote.body?.message}`);
  } else {
    sql(`insert into order_quotes (order_id, value, updated_at) values ('${orderId}', 150000, now())
      on conflict (order_id) do update set value = excluded.value, responded_at = null, updated_at = now()`);
    sql(`update orders set status = 'COTIZADA', status_changed_at = now() where id = '${orderId}'`);
    check('4. COTIZADA puesta por SQL (motor de plantillas apagado)', (await statusOf()).status === 'COTIZADA');
  }

  const portal = await login(PORTAL.email, PORTAL.password);
  if (USE_TE) {
    const state = await call(portal, 'GET', `client-portal/waste-requests/${orderId}/quote-documents`);
    const missing = state.data?.missingQuoteDocumentCodes ?? [];
    const pdf = new Blob([['%PDF-1.4', '1 0 obj<<>>endobj', 'trailer<<>>', '%%EOF', ''].join(String.fromCharCode(10))], { type: 'application/pdf' });
    const uploads = [];
    for (const code of missing) {
      const form = new FormData();
      form.append('documentKind', code);
      form.append('file', pdf, `${code.toLowerCase()}.pdf`);
      const res = await fetch(`${API}/client-portal/waste-requests/${orderId}/documents`, {
        method: 'POST',
        headers: { cookie: portal.cookie, origin: 'http://localhost:5173' },
        body: form,
      });
      uploads.push(`${code}:${res.status}`);
    }
    check('   el cliente sube los documentos que pide la cotización (contrato firmado incluido)', missing.includes('CONTRATO_FIRMADO') && uploads.every((u) => u.endsWith(':201') || u.endsWith(':200')), uploads.join(', ') || JSON.stringify(state.data).slice(0, 200));
  }
  const accepted = await call(portal, 'POST', `client-portal/waste-requests/${orderId}/respond`, { decision: 'ACEPTADA_CLIENTE' });
  check('5. El cliente acepta en el portal y queda PROGRAMADA', accepted.ok && accepted.data.status === 'PROGRAMADA', accepted.ok ? accepted.data.status : `${accepted.status} ${accepted.body?.message}`);

  const scheduled = await call(bioger, 'PATCH', `waste-requests/${orderId}/confirm-scheduling`, {
    vehicles: [{ vehicleId: anyVehicleId, driverId, driverName: 'Conductor A', pickupDate: day(1), pickupTime: `${String(5 + (Number(stamp) % 12)).padStart(2, '0')}:${String(Number(stamp) % 60).padStart(2, '0')}` }],
  });
  check('6. Se programa con vehículo y conductor', scheduled.ok, scheduled.ok ? scheduled.data.status : `${scheduled.status} ${scheduled.body?.message}`);
  const serviceId = first(sql(`select id from trip_stops where order_id = '${orderId}' order by created_at limit 1`));
  check('   queda una parada de viaje ligada a la solicitud', !!serviceId, serviceId ?? 'sin parada');

  if (serviceId) {
    const detail = await call(bioger, 'GET', `route-schedule/services/${serviceId}/detail`);
    check('7. La agenda muestra el lugar de entrega como destino', detail.ok && detail.data.deliveryAddress?.startsWith('Bodega F40') && detail.data.deliveryLat === 3.4 && detail.data.deliveryLng === -76.5, JSON.stringify(detail.data ? [detail.data.deliveryAddress, detail.data.deliveryLat, detail.data.deliveryLng] : detail.status));
    check('   y la recogida sigue siendo el punto del servicio', detail.ok && detail.data.lat === 3.4516, String(detail.data?.lat));

    const driver = await login(DRIVER.email, DRIVER.password);
    const driverDetail = await call(driver, 'GET', `driver-portal/services/${serviceId}`);
    check('8. El portal del conductor recibe el destino de entrega', driverDetail.ok && driverDetail.data.delivery?.address?.startsWith('Bodega F40'), driverDetail.ok ? JSON.stringify(driverDetail.data.delivery) : `${driverDetail.status} ${driverDetail.body?.message}`);
  }

  if (KEEP) throw Object.assign(new Error('KEEP'), { keep: true });
  const closed = await call(bioger, 'PATCH', `waste-requests/${orderId}/status`, { status: 'CERRADA', reason: 'Servicio cumplido F40' });
  check('9. PROGRAMADA pasa a CERRADA', closed.ok && closed.data.status === 'CERRADA', closed.ok ? closed.data.status : `${closed.status} ${closed.body?.message}`);
  const reopen = await call(bioger, 'PATCH', `waste-requests/${orderId}/status`, { status: 'PENDIENTE', reason: 'Prueba F40' });
  check('   CERRADA es final', !reopen.ok, String(reopen.status));

  const history = sql(`select to_status from order_status_changes where order_id = '${orderId}' order by changed_at, id`).map((r) => r[0]);
  check('10. El historial guarda cada cambio', history.includes('PENDIENTE_COTIZACION') && history.includes('COTIZADA') && history.includes('PROGRAMADA') && history.at(-1) === 'CERRADA', history.join(' → '));
} catch (error) {
  if (!error.keep) check('Sin errores inesperados', false, String(error));
} finally {
  const restored = await call(bioger, 'PUT', `admin/organizations/${ORG}/modules`, { modules: original });
  check('Se restauran los módulos de BIOGER', restored.ok && JSON.stringify(restored.data?.modules) === JSON.stringify(original));
}

if (orderId && KEEP) console.log(`Solicitud conservada: ${orderId}`);
if (orderId && !KEEP) {
  sql(`update trip_stops set status = 'CANCELADO' where order_id = '${orderId}' and status not in ('EJECUTADO', 'CANCELADO')`);
  sql(`update orders set deleted_at = now() where id = '${orderId}'`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
