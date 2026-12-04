// S6: una empresa sin el módulo de residuos crea tarifas por producto y solicitudes con lugar de entrega.
// Apaga WASTE en BIOGER durante la prueba y lo restaura al final.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const stamp = Date.now().toString().slice(-6);

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const original = (await call(bioger, 'GET', 'organization/modules')).data.modules;

const [[sourceId]] = sql(`
  select o.id from orders o join clients c on c.id = o.client_id
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.requires_transport and c.siesa_verified
    and exists (select 1 from order_line_wastes w join order_lines l on l.id = w.order_line_id where l.order_id = o.id and w.treatment_id is not null)
  order by o.folio limit 1`);
const source = (await call(bioger, 'GET', `waste-requests/${sourceId}`)).data;
const firstItem = source.items[0];

const body = (extra = {}) => ({
  clientId: source.clientId,
  requesterDocumentTypeId: source.requesterDocumentTypeId,
  requesterDocumentNumber: source.requesterDocumentNumber,
  requesterRut: source.requesterRut,
  requesterName: source.requesterName,
  requesterEmail: source.requesterEmail,
  requesterPhone: source.requesterPhone,
  legalRepresentative: source.legalRepresentative ?? 'Representante S6',
  legalRepresentativeDocument: source.legalRepresentativeDocument ?? '1000000',
  legalRepresentativeDocumentPlace: source.legalRepresentativeDocumentPlace ?? 'Cali',
  isPublicUtility: true,
  nuapCode: 'NUAP-S6',
  contractType: null,
  requiresTransport: true,
  vehicleTypeId: source.vehicleTypeId,
  axleConfigurationId: source.axleConfigurationId,
  pickupAddress: source.pickupAddress,
  pickupDepartment: source.pickupDepartment,
  pickupCity: source.pickupCity,
  pickupStartDate: source.pickupStartDate?.slice(0, 10),
  pickupWeekdays: source.pickupWeekdays ?? [],
  observations: 'Solicitud de prueba S6',
  dataProcessingAccepted: true,
  paymentTerms: 'CONTADO',
  ...extra,
});

let tariffId = null;
let orderId = null;
try {
  const off = await call(bioger, 'PUT', `admin/organizations/${ORG}/modules`, { modules: original.filter((m) => m !== 'WASTE') });
  check('Se apaga WASTE en BIOGER para la prueba', off.ok, JSON.stringify(off.body?.message ?? '').slice(0, 120));

  const requests = await call(bioger, 'GET', 'waste-requests');
  check('Sin residuos, las solicitudes responden 200', requests.status === 200, String(requests.status));
  const treatments = await call(bioger, 'GET', 'treatments');
  check('Sin residuos, los tratamientos siguen cerrados', treatments.status === 403, String(treatments.status));

  const tariff = await call(bioger, 'POST', 'tarifas-residuo', {
    name: `Producto S6 ${stamp}`,
    value: 1000,
    wasteTypeId: firstItem.wasteTypeId,
    measurementUnitId: firstItem.measurementUnitId,
    tratamientoId: firstItem.treatmentId,
  });
  tariffId = tariff.data?.id ?? null;
  const [[dimensions]] = sql(`select count(*) from tariff_waste_dimensions where tariff_id = '${tariffId}'`);
  check('Se crea una tarifa por producto sin tratamiento', tariff.ok && tariff.data.tratamientoId === null && tariff.data.disposalSite === null && dimensions === '0', tariff.ok ? '' : JSON.stringify(tariff.body).slice(0, 200));

  const duplicated = await call(bioger, 'POST', 'tarifas-residuo', {
    name: `Producto S6 bis ${stamp}`,
    value: 2000,
    wasteTypeId: firstItem.wasteTypeId,
    measurementUnitId: firstItem.measurementUnitId,
  });
  check('Otra tarifa para el mismo producto y unidad responde 409', duplicated.status === 409, `${duplicated.status} ${duplicated.body?.message ?? ''}`);

  sql(`insert into client_tariffs (organization_id, client_id, tariff_id, updated_at) values ('${ORG}', '${source.clientId}', '${tariffId}', now()) on conflict do nothing`);
  const items = [{ wasteTypeId: firstItem.wasteTypeId, approximateQuantity: 3, measurementUnitId: firstItem.measurementUnitId, tarifaResiduoId: tariffId, treatmentId: firstItem.treatmentId, disposalSiteId: firstItem.disposalSiteId }];

  const noDropoff = await call(bioger, 'POST', 'waste-requests', body({ items }));
  check('Con transporte y sin lugar de entrega responde 400', noDropoff.status === 400 && String(noDropoff.body?.message ?? '').includes('entrega'), `${noDropoff.status} ${noDropoff.body?.message ?? ''}`);

  const created = await call(bioger, 'POST', 'waste-requests', body({
    items,
    generatorIds: [],
    dropoffAddress: 'Carrera 45 # 10-20',
    dropoffDepartment: source.pickupDepartment,
    dropoffCity: source.pickupCity,
  }));
  orderId = created.data?.id ?? null;
  check('Crea la solicitud con recogida y entrega', created.ok, created.ok ? created.data.status : JSON.stringify(created.body).slice(0, 300));
  if (created.ok) {
    const order = created.data;
    check('La API devuelve el lugar de entrega', order.dropoffAddress === 'Carrera 45 # 10-20' && order.dropoffCity === source.pickupCity, JSON.stringify([order.dropoffAddress, order.dropoffCity]));
    check('Sin residuos se ignoran NUAP, tratamiento y celda', order.isPublicUtility === false && order.nuapCode === null && order.items.every((i) => i.treatmentId === null && i.disposalSiteId === null), JSON.stringify([order.isPublicUtility, order.nuapCode, order.items.map((i) => i.treatmentId)]));
    check('La tarifa por producto se aplica a la línea', order.items[0].tarifaResiduoId === tariffId && order.items[0].lineValue === 3000, JSON.stringify([order.items[0].tarifaResiduoId === tariffId, order.items[0].lineValue]));
    const stops = sql(`select position, kind, address from order_stops where order_id = '${orderId}' order by position`);
    check('Quedan dos paradas: recogida y entrega', stops.length === 2 && stops[0][1] === 'PICKUP' && stops[1][0] === '2' && stops[1][1] === 'DELIVERY' && stops[1][2] === 'Carrera 45 # 10-20', JSON.stringify(stops));
    const [[wasteRows, generators]] = sql(`select (select count(*) from order_wastes where order_id = '${orderId}'), (select count(*) from order_waste_generators where order_id = '${orderId}')`);
    check('No se guardan datos de residuos ni generadores', wasteRows === '0' && generators === '0', `${wasteRows} ${generators}`);
    const { clientId, ...editBody } = body({
      items,
      generatorIds: [],
      dropoffAddress: 'Carrera 46 # 11-30',
      dropoffDepartment: source.pickupDepartment,
      dropoffCity: source.pickupCity,
    });
    const edited = await call(bioger, 'PATCH', `waste-requests/${orderId}`, editBody);
    const [[editedAddress]] = sql(`select address from order_stops where order_id = '${orderId}' and kind = 'DELIVERY'`);
    check('Sin residuos, la edición sin tipo de recurso guarda el lugar de entrega', edited.ok && editedAddress === 'Carrera 46 # 11-30', edited.ok ? editedAddress : `${edited.status} ${edited.body?.message ?? ''}`);
  }
} finally {
  const restored = await call(bioger, 'PUT', `admin/organizations/${ORG}/modules`, { modules: original });
  check('Se restauran los módulos de BIOGER', restored.ok && JSON.stringify(restored.data?.modules) === JSON.stringify(original), JSON.stringify(restored.data?.modules));
}

const needsTreatment = await call(bioger, 'POST', 'tarifas-residuo', {
  name: `Residuo S6 ${stamp}`,
  value: 1000,
  wasteTypeId: firstItem.wasteTypeId,
  measurementUnitId: firstItem.measurementUnitId,
});
check('Con residuos, la tarifa sin tratamiento responde 400', needsTreatment.status === 400, `${needsTreatment.status} ${needsTreatment.body?.message ?? ''}`);

const noContractType = await call(bioger, 'POST', 'waste-requests', body({
  items: [{ wasteTypeId: firstItem.wasteTypeId, approximateQuantity: 3, measurementUnitId: firstItem.measurementUnitId, tarifaResiduoId: firstItem.tarifaResiduoId, treatmentId: firstItem.treatmentId, disposalSiteId: firstItem.disposalSiteId }],
  generatorIds: [],
  isPublicUtility: false,
  nuapCode: null,
}));
check('Con residuos, la solicitud sin tipo de recurso responde 400', noContractType.status === 400 && String(noContractType.body?.message ?? '').startsWith('contractType'), `${noContractType.status} ${noContractType.body?.message ?? ''}`);

const again = await call(bioger, 'GET', `waste-requests/${sourceId}`);
check('Con residuos, una solicitud de BIOGER responde igual y sin lugar de entrega', again.ok && again.data.items.every((i, n) => i.treatmentId === source.items[n].treatmentId) && again.data.dropoffAddress === null, String(again.status));

if (orderId) sql(`update orders set deleted_at = now() where id = '${orderId}'`);
if (tariffId) {
  sql(`delete from client_tariffs where tariff_id = '${tariffId}'`);
  sql(`update tariffs set deleted_at = now() where id = '${tariffId}'`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
