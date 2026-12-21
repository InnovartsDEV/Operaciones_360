import { login, call, sql, ADMIN } from './lib.mjs';
const TEREW = sql(`select id from organization where slug = 'terew'`)[0][0];
const s = await login(ADMIN.email, ADMIN.password);
await call(s, 'POST', `admin/organizations/${TEREW}/access`, {});
await call(s, 'POST', 'auth/organization/set-active', { organizationId: TEREW });
const clientId = '01a25c80-6b26-7671-8281-71d4e7e148c8';
const tariffId = '01a27a14-466d-79b7-8f08-cfd5a14768c8';
const itemId = '01a27a14-462a-7ee6-b5c2-5516340cf880';
const unitId = '01a2375a-1fa6-7241-a252-46b4356681c0';
const cl = await call(s, 'GET', `clients/${clientId}`);
console.log('client', cl.status, JSON.stringify(cl.data ?? cl.body).slice(0, 600));
let vt = sql(`select id from parameters where organization_id='${TEREW}' and code='CAMION_TEREW'`)[0]?.[0];
if (!vt) {
  const pr = await call(s, 'POST', 'parameters', { parameterTypeId: '01a17f12-8c17-79a4-9945-44b8a9e8a126', code: 'CAMION_TEREW', name: 'Camión terew', active: true, attributes: {} });
  console.log('vehicle type', pr.status, JSON.stringify(pr.data ?? pr.body).slice(0, 300));
  vt = pr.data?.id;
}
let cc = sql(`select id from parameters where organization_id='${TEREW}' and code='CC_TEREW'`)[0]?.[0];
if (!cc) {
  const pr = await call(s, 'POST', 'parameters', { parameterTypeId: '01a17f12-f857-7240-9ceb-18314cc74bb9', code: 'CC_TEREW', name: 'Cédula de ciudadanía', active: true, attributes: {} });
  console.log('doc type', pr.status);
  cc = pr.data?.id;
}
const body = {
  vehicleTypeId: vt,
  clientId, requesterDocumentTypeId: cc, legalRepresentative: 'Representante Terew', legalRepresentativeDocument: '1000000', legalRepresentativeDocumentPlace: 'Cali', requesterName: 'Cliente portal terew', requesterDocumentNumber: '900000002', requesterEmail: 'qa+portal-terew@local.test', requesterPhone: '3001234567',
  isPublicUtility: false, requiresTransport: true, pickupAddress: 'Calle 10 # 5-20', pickupDepartment: 'Valle del Cauca', pickupCity: 'Cali', pickupStartDate: '2026-12-22', pickupWeekdays: [], dropoffAddress: 'Carrera 45 # 10-20', dropoffDepartment: 'Valle del Cauca', dropoffCity: 'Cali', observations: 'Solicitud de prueba terew', dataProcessingAccepted: true, paymentTerms: 'CONTADO', creditStudyAuthorized: true,
  items: [{ wasteTypeId: itemId, approximateQuantity: 3, measurementUnitId: unitId, tarifaResiduoId: tariffId }],
  generatorIds: [], manualTrips: 1,
};
for (const n of [4]) {
  const r = await call(s, 'POST', 'orders', { ...body, observations: `Solicitud de prueba terew ${n}`, items: [{ ...body.items[0], approximateQuantity: n * 2 }] });
  console.log('create', n, r.status, r.ok ? `${r.data.folio} ${r.data.status} ${r.data.id}` : JSON.stringify(r.body).slice(0, 400));
}
