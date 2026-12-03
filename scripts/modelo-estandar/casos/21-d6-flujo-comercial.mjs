// Huella del flujo comercial de tarifas (D6.2b), contra la API real (puerto 3001).
// Recorre lo que depende de las tarifas: listas, tarifas elegibles por residuo y por vehículo (con y sin
// cliente), tarifas de cada cliente, cálculo de viajes y valor al crear una solicitud con transporte,
// vista previa de cotización y residuos que puede programar un cliente. Guarda lo que responde la API en
// out/caso21-<etiqueta>.json para comparar antes y después del cambio de código.
// Uso: node 21-d6-flujo-comercial.mjs <etiqueta>
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { login, call, sql, ORG, ADMIN, ROOT, day, CLIENTE_TARIFA_RESIDUO, CLIENTE_TARIFA_VEHICULO } from './lib.mjs';

const label = process.argv[2] ?? 'actual';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const print = {};
const record = (key, response) => {
  print[key] = { status: response.status, data: response.ok ? response.data : response.body };
  return response;
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[oldTables]] = sql(`select (to_regclass('tarifa_residuo') is not null)::text`);
const OLD = oldTables === 'true';
const WASTE_PAIRS = OLD
  ? `select distinct waste_type_id, tratamiento_id from tarifa_residuo where organization_id = '${ORG}' order by 1, 2`
  : `select distinct t.item_type_id, d.treatment_id from tariffs t join tariff_waste_dimensions d on d.tariff_id = t.id where t.organization_id = '${ORG}' and t.basis = 'ITEM_UNIT' order by 1, 2`;
const VEHICLE_TYPES = OLD
  ? `select distinct vehicle_type_id from tarifa_vehiculo where organization_id = '${ORG}' order by 1`
  : `select distinct vehicle_type_id from tariffs where organization_id = '${ORG}' and basis = 'VEHICLE_TYPE' order by 1`;
const [[orderLineTariff]] = sql(`select column_name from information_schema.columns where table_name = 'order_lines' and column_name in ('tarifa_residuo_id', 'tariff_id')`);
const [[orderTransportTariff]] = sql(`select column_name from information_schema.columns where table_name = 'order_transports' and column_name = 'transport_tariff_id'`);

check('Lista de tarifas de residuo', record('tarifas-residuo', await call(bioger, 'GET', 'tarifas-residuo?limit=200')).ok);
check('Lista de tarifas de vehículo', record('tarifas-vehiculo', await call(bioger, 'GET', 'tarifas-vehiculo?limit=200')).ok);

const wastePairs = sql(WASTE_PAIRS);
const clients = sql(`select x.client_id from (select client_id from ${CLIENTE_TARIFA_RESIDUO} union select client_id from ${CLIENTE_TARIFA_VEHICULO}) x join clients c on c.id = x.client_id where c.organization_id = '${ORG}' and c.deleted_at is null order by 1`).map(([id]) => id);
let selectableOk = true;
for (const [wasteTypeId, tratamientoId] of wastePairs) {
  for (const clientId of ['', ...clients]) {
    const r = record(`selectable-residuo:${wasteTypeId}:${tratamientoId}:${clientId}`,
      await call(bioger, 'GET', `tarifas-residuo/selectable?wasteTypeId=${wasteTypeId}&tratamientoId=${tratamientoId}${clientId ? `&clientId=${clientId}` : ''}`));
    selectableOk &&= r.ok;
  }
}
check('Tarifas de residuo elegibles, con y sin cliente', selectableOk, `${wastePairs.length} pares × ${clients.length + 1}`);

const vehicleTypes = sql(VEHICLE_TYPES).map(([id]) => id);
let vehicleOk = true;
for (const vehicleTypeId of vehicleTypes) {
  for (const clientId of ['', ...clients]) {
    const r = record(`selectable-vehiculo:${vehicleTypeId}:${clientId}`,
      await call(bioger, 'GET', `tarifas-vehiculo/selectable?vehicleTypeId=${vehicleTypeId}${clientId ? `&clientId=${clientId}` : ''}`));
    vehicleOk &&= r.ok;
  }
}
check('Tarifas de vehículo elegibles, con y sin cliente', vehicleOk, `${vehicleTypes.length} tipos × ${clients.length + 1}`);

let clientOk = true;
for (const clientId of clients) {
  clientOk &&= record(`cliente-residuo:${clientId}`, await call(bioger, 'GET', `clients/${clientId}/tarifas-residuo`)).ok;
  clientOk &&= record(`cliente-vehiculo:${clientId}`, await call(bioger, 'GET', `clients/${clientId}/tarifas-vehiculo`)).ok;
}
check('Tarifas asignadas a cada cliente', clientOk, `${clients.length} clientes`);

const [[sourceId]] = sql(`
  select o.id from orders o join clients c on c.id = o.client_id
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.requires_transport and c.siesa_verified
    and exists (select 1 from order_transports t where t.order_id = o.id and t.${orderTransportTariff} is not null)
    and exists (select 1 from order_lines l where l.order_id = o.id and l.${orderLineTariff} is not null)
  order by o.folio limit 1`);
const source = (await call(bioger, 'GET', `waste-requests/${sourceId}`)).data;
const body = {
  clientId: source.clientId,
  requesterDocumentTypeId: source.requesterDocumentTypeId,
  requesterDocumentNumber: source.requesterDocumentNumber,
  requesterRut: source.requesterRut,
  requesterName: source.requesterName,
  requesterEmail: source.requesterEmail,
  requesterPhone: source.requesterPhone,
  legalRepresentative: source.legalRepresentative ?? 'Representante D6',
  legalRepresentativeDocument: source.legalRepresentativeDocument ?? '1000000',
  legalRepresentativeDocumentPlace: source.legalRepresentativeDocumentPlace ?? 'Cali',
  isPublicUtility: source.isPublicUtility ?? false,
  contractType: source.contractType ?? 'PRIVATE',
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
  tarifaVehiculoId: source.tarifaVehiculoId,
  pickupAddress: source.pickupAddress,
  pickupDepartment: source.pickupDepartment,
  pickupCity: source.pickupCity,
  pickupStartDate: day(30),
  pickupWeekdays: source.pickupWeekdays ?? [],
  observations: 'Solicitud de prueba D6',
  dataProcessingAccepted: true,
  paymentTerms: 'CONTADO',
};
const created = await call(bioger, 'POST', 'waste-requests', body);
check('BIOGER crea una solicitud con residuos y transporte', created.ok, created.ok ? created.data.status : JSON.stringify(created.body).slice(0, 300));
if (created.ok) {
  const order = created.data;
  print.solicitud = {
    status: order.status,
    tarifaVehiculoId: order.tarifaVehiculoId,
    tripsCount: order.tripsCount,
    tariffValue: order.tariffValue,
    vehicleTariffValue: order.vehicleTariffValue,
    items: order.items.map((i) => ({ wasteTypeId: i.wasteTypeId, tarifaResiduoId: i.tarifaResiduoId, tariffValue: i.tariffValue, lineValue: i.lineValue })),
  };
  check('La solicitud trae viajes y valor calculados', order.tripsCount !== undefined, `viajes ${order.tripsCount}, valor ${order.tariffValue}`);
  await call(bioger, 'DELETE', `waste-requests/${order.id}`);
}

const [[pendingId]] = sql(`select id from orders where organization_id = '${ORG}' and status = 'PENDIENTE_COTIZACION' and deleted_at is null order by folio limit 1`);
const preview = record('vista-previa', await call(bioger, 'POST', `waste-requests/${pendingId}/quote/preview`, {
  value: 1000000,
  observations: 'Prueba D6: ajuste del total',
  contract: { legalRepresentative: 'Representante D6', legalRepresentativeDocument: '1000000', legalRepresentativeDocumentPlace: 'Cali', durationMonths: 12, startDate: day(1), endDate: day(366) },
}));
check('La vista previa de cotización responde (con datos o con su error de validación)', preview.status !== 500, String(preview.status));

let eligibilityOk = true;
for (const clientId of clients) {
  eligibilityOk &&= record(`residuos-cliente:${clientId}`, await call(bioger, 'GET', `waste-requests/catalogs?clientId=${clientId}`)).status !== 500;
}
check('Catálogos por cliente responden', eligibilityOk);

const file = join(ROOT, 'scripts', 'modelo-estandar', 'out', `caso21-${label}.json`);
writeFileSync(file, JSON.stringify(print, null, 1));
console.log(`huella: ${file}`);
console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
