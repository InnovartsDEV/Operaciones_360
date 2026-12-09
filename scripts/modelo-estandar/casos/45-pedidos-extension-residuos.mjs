// C5.8a: datos de residuos de una solicitud (order_wastes, order_line_wastes, generadores) escritos por el puerto
// ORDER_EXTENSION. Crea y edita una solicitud de BIOGER con generadores, tratamiento y datos de servicio público,
// la busca por tratamiento y la borra. Debe dar lo mismo antes y después de C5.8a.
import { login, call, sql, ORG, ADMIN, day } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const stamp = Date.now().toString().slice(-6);
const first = (rows) => rows[0]?.[0] ?? null;

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const sourceId = first(sql(`
  select o.id from orders o
  join order_lines l on l.order_id = o.id
  join order_line_wastes lw on lw.order_line_id = l.id
  where o.organization_id = '${ORG}' and o.deleted_at is null and lw.treatment_id is not null
    and (select count(*) from client_parties cp where cp.client_id = o.client_id) >= 2
    and exists (select 1 from vehicles v where v.client_id = o.client_id and v.is_active and v.deleted_at is null)
  group by o.id order by o.folio limit 1`));
if (!sourceId) throw new Error('sin solicitud de origen con tratamiento y dos generadores');
const source = (await call(bioger, 'GET', `waste-requests/${sourceId}`)).data;
const generatorIds = sql(`select party_id from client_parties where client_id = '${source.clientId}' order by party_id`).map((r) => r[0]);
const line = source.items.find((item) => item.treatmentId);
const clientVehicleId = first(sql(`select id from vehicles where client_id = '${source.clientId}' and is_active and deleted_at is null order by id limit 1`));
if (!clientVehicleId) throw new Error('el cliente de origen no tiene vehículos propios');

const body = (extra = {}) => ({
  clientId: source.clientId,
  requesterDocumentTypeId: source.requesterDocumentTypeId,
  requesterDocumentNumber: source.requesterDocumentNumber,
  requesterRut: source.requesterRut,
  requesterName: source.requesterName,
  requesterEmail: source.requesterEmail,
  requesterPhone: source.requesterPhone,
  legalRepresentative: source.legalRepresentative ?? 'Representante F45',
  legalRepresentativeDocument: source.legalRepresentativeDocument ?? '1000000',
  legalRepresentativeDocumentPlace: source.legalRepresentativeDocumentPlace ?? 'Cali',
  isPublicUtility: false,
  contractType: 'PRIVATE',
  requiresTransport: false,
  pickupAddress: source.pickupAddress ?? 'Calle 10 # 5-20',
  pickupDepartment: source.pickupDepartment,
  pickupCity: source.pickupCity,
  pickupStartDate: day(1),
  pickupWeekdays: [],
  delivery: { vehicleIds: [clientVehicleId], principalVehicleId: clientVehicleId, estimatedDate: day(2) },
  observations: `Extensión de residuos F45 ${stamp}`,
  dataProcessingAccepted: true,
  paymentTerms: 'CONTADO',
  generatorIds,
  items: [{
    wasteTypeId: line.wasteTypeId,
    approximateQuantity: 3,
    measurementUnitId: line.measurementUnitId,
    tarifaResiduoId: line.tarifaResiduoId,
    treatmentId: line.treatmentId,
  }],
  ...extra,
});

let orderId = null;
try {
  const created = await call(bioger, 'POST', 'waste-requests', body());
  orderId = created.data?.id ?? null;
  check('1. Crea la solicitud con generadores y tratamiento', created.ok, created.ok ? created.data.status : JSON.stringify(created.body).slice(0, 300));
  if (!orderId) throw new Error('sin solicitud');
  let order = created.data;
  const names = order.generators.map((g) => g.name);
  check('   trae los dos generadores ordenados por nombre', order.generators.length === 2 && names.join() === [...names].sort((a, b) => a.localeCompare(b, 'es')).join(), names.join(' | '));
  check('   cada generador trae tipo y número de documento', order.generators.every((g) => g.documentTypeId && g.documentTypeName && g.documentNumber));
  check('   la línea trae el tratamiento', order.items[0].treatmentId === line.treatmentId && order.items[0].treatment?.id === line.treatmentId, order.items[0].treatment?.name ?? 'sin tratamiento');
  check('   guarda el tipo de recurso en order_wastes', first(sql(`select contract_type from order_wastes where order_id = '${orderId}'`)) === 'PRIVATE' && order.contractType === 'PRIVATE' && order.isPublicUtility === false && order.nuapCode === null);

  const { clientId: _c, ...editBody } = body({
    generatorIds: [generatorIds[0]],
    isPublicUtility: true,
    nuapCode: `NUAP-${stamp}`,
    contractType: 'PUBLIC',
  });
  const edited = await call(bioger, 'PATCH', `waste-requests/${orderId}`, editBody);
  check('2. Edita: un generador y servicio público', edited.ok, edited.ok ? '' : `${edited.status} ${edited.body?.message}`);
  order = (await call(bioger, 'GET', `waste-requests/${orderId}`)).data;
  check('   queda un solo generador', order.generators.length === 1 && order.generators[0].id === generatorIds[0]);
  check('   guarda servicio público, NUAP y tipo de recurso', order.isPublicUtility === true && order.nuapCode === `NUAP-${stamp}` && order.contractType === 'PUBLIC', `${order.isPublicUtility} ${order.nuapCode} ${order.contractType}`);
  check('   en la base: 1 generador y 1 fila de order_wastes', first(sql(`select count(*) from order_waste_generators where order_id = '${orderId}'`)) === '1' && first(sql(`select count(*) from order_wastes where order_id = '${orderId}'`)) === '1');
  check('   la línea conserva el tratamiento', order.items[0].treatmentId === line.treatmentId);

  const { clientId: _c2, ...plainBody } = body({ generatorIds: [] });
  const cleared = await call(bioger, 'PATCH', `waste-requests/${orderId}`, plainBody);
  order = cleared.data;
  check('3. Edita sin generadores ni servicio público: queda el cliente como generador', cleared.ok && order.generators.length === 1 && order.isPublicUtility === false && order.nuapCode === null && first(sql(`select count(*) from order_waste_generators where order_id = '${orderId}'`)) === '1' && first(sql(`select count(*) from order_wastes where order_id = '${orderId}'`)) === '1', `${cleared.status} ${order?.generators?.map((g) => g.name).join(' | ')}`);

  const listed = await call(bioger, 'GET', `waste-requests?treatmentId=${line.treatmentId}&search=${encodeURIComponent(order.folio)}&limit=50&offset=0`);
  check('4. La lista filtrada por tratamiento la incluye', listed.ok && listed.data.items.some((item) => item.id === orderId), `${listed.data?.items?.length ?? listed.status}`);
  const other = first(sql(`select id from waste_treatments where organization_id = '${ORG}' and id <> '${line.treatmentId}' and deleted_at is null limit 1`));
  if (other) {
    const excluded = await call(bioger, 'GET', `waste-requests?treatmentId=${other}&search=${encodeURIComponent(order.folio)}&limit=50&offset=0`);
    check('   filtrada por otro tratamiento no la incluye', excluded.ok && !excluded.data.items.some((item) => item.id === orderId));
  }
} finally {
  if (orderId) await call(bioger, 'DELETE', `waste-requests/${orderId}`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
