// Editar una solicitud conserva los precios que ya tenía si la tarifa no cambió, aunque el catálogo haya subido.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[orderId]] = sql(`
  select o.id from orders o
  join order_transports t on t.order_id = o.id
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.requires_transport
    and o.status in ('PENDIENTE', 'PENDIENTE_COTIZACION') and t.transport_tariff_id is not null and t.vehicle_tariff_value is not null
    and exists (select 1 from order_lines l where l.order_id = o.id and l.tariff_id is not null)
  order by o.folio limit 1`);
const before = (await call(bioger, 'GET', `waste-requests/${orderId}`)).data;
const item = before.items.find((i) => i.tarifaResiduoId && i.tariffValue !== null);

const bodyOf = (wr, items) => ({
  requesterDocumentTypeId: wr.requesterDocumentTypeId,
  requesterDocumentNumber: wr.requesterDocumentNumber,
  requesterRut: wr.requesterRut,
  requesterName: wr.requesterName,
  requesterEmail: wr.requesterEmail,
  requesterPhone: wr.requesterPhone,
  legalRepresentative: wr.legalRepresentative ?? 'Representante caso 39',
  legalRepresentativeDocument: wr.legalRepresentativeDocument ?? '1000039',
  legalRepresentativeDocumentPlace: wr.legalRepresentativeDocumentPlace ?? 'Cali',
  isPublicUtility: wr.isPublicUtility,
  nuapCode: wr.nuapCode,
  contractType: wr.contractType ?? 'PRIVATE',
  generatorIds: (wr.generators ?? []).map((g) => g.id),
  items,
  requiresTransport: wr.requiresTransport,
  vehicleTypeId: wr.vehicleTypeId,
  axleConfigurationId: wr.axleConfigurationId,
  tarifaVehiculoId: wr.tarifaVehiculoId,
  manualTrips: wr.manualTrips ?? null,
  pickupAddress: wr.pickupAddress,
  pickupDepartment: wr.pickupDepartment,
  pickupCity: wr.pickupCity,
  pickupLat: wr.pickupLat,
  pickupLng: wr.pickupLng,
  pickupFrequencyId: wr.pickupFrequencyId,
  pickupStartDate: wr.pickupStartDate?.slice(0, 10) ?? null,
  pickupWeekdays: wr.pickupWeekdays ?? [],
  observations: wr.observations,
  dataProcessingAccepted: true,
  paymentTerms: wr.paymentTerms,
  creditStudyAuthorized: wr.creditStudyAuthorized ?? false,
});
const itemsOf = (wr, factor = 1) =>
  wr.items.map((i) => ({
    wasteTypeId: i.wasteTypeId,
    approximateQuantity: i.approximateQuantity * factor,
    measurementUnitId: i.measurementUnitId,
    tarifaResiduoId: i.tarifaResiduoId,
    treatmentId: i.treatmentId,
    disposalSiteId: i.disposalSiteId,
  }));

const [[oldVehicle]] = sql(`select value from tariffs where id = '${before.tarifaVehiculoId}'`);
const [[oldItem]] = sql(`select value from tariffs where id = '${item.tarifaResiduoId}'`);
try {
  sql(`update tariffs set value = value + 1000 where id in ('${before.tarifaVehiculoId}', '${item.tarifaResiduoId}')`);
  const selectable = await call(bioger, 'GET', `tarifas-vehiculo/selectable?vehicleTypeId=${before.vehicleTypeId}&clientId=${before.clientId}`);
  const catalogVehicle = selectable.data.find((t) => t.id === before.tarifaVehiculoId)?.value;
  check('El catálogo ya tiene otro precio de transporte', catalogVehicle !== before.vehicleTariffValue, `${catalogVehicle} vs ${before.vehicleTariffValue}`);

  const same = await call(bioger, 'PATCH', `waste-requests/${orderId}`, bodyOf(before, itemsOf(before)));
  const after = same.data;
  check('Editar sin cambios responde 200', same.ok, same.ok ? '' : `${same.status} ${same.body?.message ?? ''}`);
  if (same.ok) {
    check('Conserva el precio del transporte', after.vehicleTariffValue === before.vehicleTariffValue && after.listVehicleTariffValue === before.listVehicleTariffValue, `${after.vehicleTariffValue} vs ${before.vehicleTariffValue}`);
    check('Conserva el valor del transporte', after.transportValue === before.transportValue, `${after.transportValue} vs ${before.transportValue}`);
    const afterItem = after.items.find((i) => i.tarifaResiduoId === item.tarifaResiduoId);
    check('Conserva el precio del ítem', afterItem?.tariffValue === item.tariffValue && afterItem?.listTariffValue === item.listTariffValue, `${afterItem?.tariffValue} vs ${item.tariffValue}`);
    check('Conserva el total', after.tariffValue === before.tariffValue, `${after.tariffValue} vs ${before.tariffValue}`);
  }

  const doubled = await call(bioger, 'PATCH', `waste-requests/${orderId}`, bodyOf(before, itemsOf(before, 2)));
  if (doubled.ok) {
    const doubledItem = doubled.data.items.find((i) => i.tarifaResiduoId === item.tarifaResiduoId);
    check('Con otra cantidad, la línea usa el precio guardado', doubledItem.tariffValue === item.tariffValue && Math.abs(doubledItem.lineValue - item.lineValue * 2) < 0.01, `${doubledItem.lineValue} vs ${item.lineValue * 2}`);
  } else {
    check('Con otra cantidad, la línea usa el precio guardado', false, `${doubled.status} ${doubled.body?.message ?? ''}`);
  }
} finally {
  sql(`update tariffs set value = ${oldVehicle} where id = '${before.tarifaVehiculoId}'`);
  sql(`update tariffs set value = ${oldItem} where id = '${item.tarifaResiduoId}'`);
  const restored = await call(bioger, 'PATCH', `waste-requests/${orderId}`, bodyOf(before, itemsOf(before)));
  check('La solicitud vuelve a sus cantidades', restored.ok && restored.data.tariffValue === before.tariffValue, `${restored.status} ${restored.data?.tariffValue} vs ${before.tariffValue}`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
