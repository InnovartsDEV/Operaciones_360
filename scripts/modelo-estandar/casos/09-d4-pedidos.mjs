// Comprobación de D4 · pedidos, contra la API real (puerto 3001).
// Crea una solicitud por la API copiando otra que ya existe, y revisa en la base que cada dato
// quede en su tabla: orders, order_lines, order_wastes, order_line_wastes y order_status_changes.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const sqlFails = (query) => {
  try {
    sql(query);
    return false;
  } catch {
    return true;
  }
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[sourceId]] = sql(`
  select o.id from orders o join clients c on c.id = o.client_id
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.requires_transport and c.siesa_verified
    and exists (select 1 from order_line_wastes w join order_lines l on l.id = w.order_line_id where l.order_id = o.id and w.treatment_id is not null)
  order by o.folio limit 1`);
const source = (await call(bioger, 'GET', `waste-requests/${sourceId}`)).data;
check('La solicitud de origen se lee con sus datos de residuos', !!source?.contractType && source.items.every((i) => i.treatmentId && i.disposalSiteId && i.treatment?.name), JSON.stringify({ contract: source?.contractType, items: source?.items?.length }));

const body = {
  clientId: source.clientId,
  requesterDocumentTypeId: source.requesterDocumentTypeId,
  requesterDocumentNumber: source.requesterDocumentNumber,
  requesterRut: source.requesterRut,
  requesterName: source.requesterName,
  requesterEmail: source.requesterEmail,
  requesterPhone: source.requesterPhone,
  legalRepresentative: source.legalRepresentative ?? 'Representante D4',
  legalRepresentativeDocument: source.legalRepresentativeDocument ?? '1000000',
  legalRepresentativeDocumentPlace: source.legalRepresentativeDocumentPlace ?? 'Cali',
  isPublicUtility: true,
  nuapCode: 'NUAP-D4',
  contractType: 'PUBLIC',
  items: source.items.map((item) => ({
    wasteTypeId: item.wasteTypeId,
    approximateQuantity: item.approximateQuantity,
    measurementUnitId: item.measurementUnitId,
    tarifaResiduoId: item.tarifaResiduoId,
    treatmentId: item.treatmentId,
    disposalSiteId: item.disposalSiteId,
  })),
  requiresTransport: true,
  vehicleTypeId: source.vehicleTypeId,
  axleConfigurationId: source.axleConfigurationId,
  pickupAddress: source.pickupAddress,
  pickupDepartment: source.pickupDepartment,
  pickupCity: source.pickupCity,
  pickupStartDate: source.pickupStartDate?.slice(0, 10),
  pickupWeekdays: source.pickupWeekdays ?? [],
  observations: 'Solicitud de prueba D4',
  dataProcessingAccepted: true,
  paymentTerms: 'CONTADO',
};

const created = await call(bioger, 'POST', 'waste-requests', body);
check('BIOGER crea una solicitud', created.ok, created.ok ? created.data.status : JSON.stringify(created.body).slice(0, 300));
if (created.ok) {
  const order = created.data;
  check(
    'La API devuelve NUAP, servicio público y tipo de contrato como antes',
    order.isPublicUtility === true && order.nuapCode === 'NUAP-D4' && order.contractType === 'PUBLIC',
    JSON.stringify({ p: order.isPublicUtility, n: order.nuapCode, c: order.contractType }),
  );
  check(
    'Y cada línea con su tratamiento y celda',
    order.items.length === body.items.length && order.items.every((i, n) => i.treatmentId === body.items[n].treatmentId && i.disposalSiteId === body.items[n].disposalSiteId && !!i.treatment?.name),
    JSON.stringify(order.items.map((i) => [i.treatmentId?.slice(-4), i.disposalSiteId?.slice(-4)])),
  );
  const [[inOrders]] = sql(`select count(*) from orders where id = '${order.id}'`);
  check('El pedido queda en orders', inOrders === '1', inOrders);
  const [[pu, nuap, ct]] = sql(`select is_public_utility, nuap_code, contract_type from order_wastes where order_id = '${order.id}'`);
  check('Los datos de residuos del pedido quedan en order_wastes', pu === 't' && nuap === 'NUAP-D4' && ct === 'PUBLIC', `${pu} ${nuap} ${ct}`);
  const [[lines, profiles]] = sql(`select count(*), count(w.order_line_id) from order_lines l left join order_line_wastes w on w.order_line_id = l.id where l.order_id = '${order.id}'`);
  check('Cada línea tiene su perfil en order_line_wastes', lines === String(body.items.length) && profiles === lines, `${lines} ${profiles}`);
  const [[firstFrom, firstTo]] = sql(`select coalesce(from_status::text, '-'), to_status from order_status_changes where order_id = '${order.id}' order by changed_at, created_at limit 1`);
  check('El historial registra la creación', firstFrom === '-' && firstTo === order.status, `${firstFrom} → ${firstTo}`);

  const list = await call(bioger, 'GET', `waste-requests?treatmentId=${body.items[0].treatmentId}&limit=200`);
  const listed = (list.data?.items ?? list.data ?? []).some?.((r) => r.id === order.id);
  check('El filtro por tratamiento la encuentra', list.ok && listed, String(list.status));

  const edited = await call(bioger, 'PATCH', `waste-requests/${order.id}`, { ...body, clientId: undefined, isPublicUtility: false, nuapCode: null, contractType: 'PRIVATE', pickupAddress: 'Calle editada 33 # 1-01', pickupWeekdays: ['Mar'], pickupLat: 10.4, pickupLng: null });
  const [[pu2, nuap2, ct2]] = sql(`select is_public_utility, coalesce(nuap_code, '-'), contract_type from order_wastes where order_id = '${order.id}'`);
  check('Editar la solicitud actualiza order_wastes', edited.ok && pu2 === 'f' && nuap2 === '-' && ct2 === 'PRIVATE', `${edited.status} ${pu2} ${nuap2} ${ct2} ${edited.ok ? '' : JSON.stringify(edited.body).slice(0, 200)}`);
  const pickups = sql(`select address, array_to_string(weekdays, ','), lat is null and lng is null, location_id is not null from order_stops where order_id = '${order.id}'`);
  check('Editar la recogida deja una sola parada con los datos nuevos', pickups.length === 1 && pickups[0].join('|') === 'Calle editada 33 # 1-01|Mar|t|t' && edited.data?.pickupAddress === 'Calle editada 33 # 1-01', JSON.stringify(pickups));
  const [[contractFrom = '', contractTo = '']] = sql(`select coalesce(metadata->'changes'->'contractType'->>'from', ''), coalesce(metadata->'changes'->'contractType'->>'to', '') from audit_logs where entity_type = 'WasteRequest' and entity_id = '${order.id}' and action like '%updated' order by created_at desc limit 1`);
  check('La auditoría registra el cambio de un dato de residuos (de PUBLIC a PRIVATE)', contractFrom === 'PUBLIC' && contractTo === 'PRIVATE', `${contractFrom} → ${contractTo}`);
  const [[lines2, profiles2]] = sql(`select count(*), count(w.order_line_id) from order_lines l left join order_line_wastes w on w.order_line_id = l.id where l.order_id = '${order.id}'`);
  check('Las líneas reescritas conservan su perfil', lines2 === String(body.items.length) && profiles2 === lines2, `${lines2} ${profiles2}`);

  const rejected = await call(bioger, 'PATCH', `waste-requests/${order.id}/status`, { status: 'RECHAZADA', reason: 'Prueba D4' });
  check('BIOGER rechaza la solicitud', rejected.ok && rejected.data.status === 'RECHAZADA', `${rejected.status} ${rejected.ok ? '' : JSON.stringify(rejected.body).slice(0, 200)}`);
  const history = sql(`select coalesce(from_status::text, '-'), to_status, coalesce(reason, '-'), (changed_by_user_id is not null) from order_status_changes where order_id = '${order.id}' order by changed_at, created_at`);
  const last = history[history.length - 1];
  check('El historial registra el cambio con estado anterior, motivo y usuario', history.length === 2 && last[0] === order.status && last[1] === 'RECHAZADA' && last[2] === 'Prueba D4' && last[3] === 't', JSON.stringify(history));

  const removed = await call(bioger, 'DELETE', `waste-requests/${order.id}`);
  check('BIOGER borra la solicitud de prueba', removed.ok, String(removed.status));
}

// --- H10 y H9 en la base -------------------------------------------------------------
const [[anyOrder]] = sql(`select id from orders limit 1`);
const [[anyDraft]] = sql(`select id from order_drafts limit 1`);
check('H10: un documento con pedido y borrador a la vez se rechaza', sqlFails(`insert into order_documents (order_id, draft_id, document_kind, original_name, storage_path, mime_type, size_bytes) values ('${anyOrder}', '${anyDraft}', 'X', 'x', 'x', 'x', 1)`));
check('H10: un documento sin pedido ni borrador se rechaza', sqlFails(`insert into order_documents (document_kind, original_name, storage_path, mime_type, size_bytes) values ('X', 'x', 'x', 'x', 1)`));
check('H9: una unidad de medida que no existe se rechaza', sqlFails(`update order_lines set measurement_unit_id = gen_random_uuid() where id = (select id from order_lines limit 1)`));

const [[historyRows, orders]] = sql(`select (select count(distinct order_id) from order_status_changes), (select count(*) from orders)`);
check('Cada pedido tiene historial de estados', historyRows === orders, `${historyRows}/${orders}`);

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
