import { login, call, sql, ADMIN, API, day } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const one = (query) => sql(query)[0]?.[0] ?? null;

const TEREW = one(`select id from organization where slug = 'terew'`);
if (!TEREW) throw new Error('No existe la empresa terew');
const CLIENT = '01a25c80-6b26-7671-8281-71d4e7e148c8';
const ITEM = '01a27a14-462a-7ee6-b5c2-5516340cf880';
const TARIFF = '01a27a14-466d-79b7-8f08-cfd5a14768c8';
const KG = one(`select id from parameters where organization_id = '${TEREW}' and code = 'KG' and deleted_at is null`);
const VEHICLE_TYPE = one(`select id from parameters where organization_id = '${TEREW}' and code = 'CAMION_TEREW'`);
const DOC_TYPE = one(`select id from parameters where organization_id = '${TEREW}' and code = 'CC_TEREW'`);
if (!KG || !VEHICLE_TYPE || !DOC_TYPE) throw new Error('Faltan datos de terew: corre antes _terew-datos.mjs');

const DRIVER_EMAIL = 'conductor.terew@local.test';
const DRIVER_PASSWORD = 'Conductor#2026x';
const PLATE = 'TRW056';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const CHECKLIST = { documents: true, maintenance: true, fuel: true, safetyKit: true };
const stamp = Date.now() % 100000;

const superadmin = await login(ADMIN.email, ADMIN.password);
const original = (await call(superadmin, 'GET', `admin/organizations/${TEREW}/modules`)).data?.modules;
if (!Array.isArray(original)) throw new Error('No se pudieron leer los módulos de terew');

async function setModules(modules) {
  const r = await call(superadmin, 'PUT', `admin/organizations/${TEREW}/modules`, { modules });
  if (!r.ok) throw new Error(`No se pudieron cambiar los módulos de terew: ${r.status} ${JSON.stringify(r.body)}`);
}

async function adminSession() {
  const session = await login(ADMIN.email, ADMIN.password);
  await call(session, 'POST', `admin/organizations/${TEREW}/access`, {});
  const active = await call(session, 'POST', 'auth/organization/set-active', { organizationId: TEREW });
  if (!active.ok) throw new Error(`set-active terew: ${active.status}`);
  return session;
}

async function ensureVehicle(admin) {
  const existing = one(`select id from vehicles where organization_id = '${TEREW}' and plate = '${PLATE}' and deleted_at is null`);
  if (existing) return existing;
  const r = await call(admin, 'POST', 'vehicles', { kind: 'VEHICLE', plate: PLATE, name: 'Camión caso 56', vehicleTypeId: VEHICLE_TYPE, capacityKg: 10000, requiresExitWeighing: false });
  if (!r.ok) throw new Error(`vehículo: ${r.status} ${JSON.stringify(r.body)}`);
  return r.data.id;
}

async function ensureDriver(admin, vehicleId) {
  let driverId = one(`select id from drivers where organization_id = '${TEREW}' and email = '${DRIVER_EMAIL}' and deleted_at is null`);
  if (!driverId) {
    const r = await call(admin, 'POST', 'drivers', { name: 'Conductor Terew 56', email: DRIVER_EMAIL, typeDocument: 'CC', numberDocument: '1056056056' });
    if (!r.ok) throw new Error(`conductor: ${r.status} ${JSON.stringify(r.body)}`);
    driverId = r.data.id;
  }
  await call(admin, 'POST', `drivers/${driverId}/portal-access`, undefined);
  const pw = await call(admin, 'POST', `drivers/${driverId}/portal-access/password`, { password: DRIVER_PASSWORD });
  if (!pw.ok) throw new Error(`clave del conductor: ${pw.status} ${JSON.stringify(pw.body)}`);
  if (!one(`select id from vehicle_assignments where driver_id = '${driverId}' and vehicle_id = '${vehicleId}' and is_active`)) {
    const a = await call(admin, 'POST', 'vehicle-assignments', { driverId, vehicleId });
    if (!a.ok) throw new Error(`asignación: ${a.status} ${JSON.stringify(a.body)}`);
  }
  return driverId;
}

async function createOrder(admin, label, quantityKg) {
  const r = await call(admin, 'POST', 'orders', {
    vehicleTypeId: VEHICLE_TYPE,
    clientId: CLIENT,
    requesterDocumentTypeId: DOC_TYPE,
    legalRepresentative: 'Representante Terew',
    legalRepresentativeDocument: '1000000',
    legalRepresentativeDocumentPlace: 'Cali',
    requesterName: 'Cliente portal terew',
    requesterDocumentNumber: '900000002',
    requesterEmail: 'qa+portal-terew@local.test',
    requesterPhone: '3001234567',
    isPublicUtility: false,
    requiresTransport: true,
    pickupAddress: 'Calle 10 # 5-20',
    pickupDepartment: 'Valle del Cauca',
    pickupCity: 'Cali',
    pickupStartDate: day(0),
    pickupWeekdays: [],
    dropoffAddress: 'Carrera 45 # 10-20',
    dropoffDepartment: 'Valle del Cauca',
    dropoffCity: 'Cali',
    observations: `Caso 56 ${label}`,
    dataProcessingAccepted: true,
    paymentTerms: 'CONTADO',
    creditStudyAuthorized: true,
    items: [{ wasteTypeId: ITEM, approximateQuantity: quantityKg, measurementUnitId: KG, tarifaResiduoId: TARIFF }],
    generatorIds: [],
    manualTrips: 1,
  });
  if (!r.ok) throw new Error(`solicitud ${label}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.data;
}

async function schedule(admin, orderId, vehicleId, driverId, minute) {
  const r = await call(admin, 'PATCH', `orders/${orderId}/confirm-scheduling`, {
    vehicles: [{ vehicleId, driverId, driverName: 'Conductor Terew 56', pickupDate: day(0), pickupTime: `05:${String(minute).padStart(2, '0')}` }],
  });
  if (!r.ok) throw new Error(`programar: ${r.status} ${JSON.stringify(r.body)}`);
  return one(`select id from trip_stops where order_id = '${orderId}' order by created_at desc limit 1`);
}

const orderState = (orderId) => {
  const [status, deliveredKg] = sql(`select status, fulfilled_kg from orders where id = '${orderId}'`)[0] ?? [];
  return { status, deliveredKg: Number(deliveredKg) };
};
const stopStatus = (stopId) => one(`select status from trip_stops where id = '${stopId}'`);

const created = [];
try {
  await setModules(original.filter((module) => !['WEIGHING', 'QUOTES', 'CREDIT_CHECK', 'WASTE'].includes(module)));
  const admin = await adminSession();
  const vehicleId = await ensureVehicle(admin);
  const driverId = await ensureDriver(admin, vehicleId);
  sql(`update trip_stops set status = 'CANCELADO' where vehicle_id = '${vehicleId}' and status not in ('EJECUTADO', 'CANCELADO', 'PENDIENTE_INGRESO')`);

  const first = await createOrder(admin, `conductor ${stamp}`, 2000);
  created.push(first.id);
  check('1. Sin cotización, la solicitud entra PROGRAMADA', first.status === 'PROGRAMADA', first.status);
  const stopA = await schedule(admin, first.id, vehicleId, driverId, stamp % 30);
  check('   queda una parada ligada a la solicitud', !!stopA, stopA ?? 'sin parada');

  const driver = await login(DRIVER_EMAIL, DRIVER_PASSWORD);
  const departure = await call(driver, 'POST', `driver-portal/vehicle/${vehicleId}/departure`, { checklist: CHECKLIST, lat: 3.45, lng: -76.53 });
  check('2. El conductor registra la salida del vehículo (o ya estaba registrada hoy)', departure.ok || departure.status === 409, `${departure.status} ${departure.body?.message ?? ''}`);
  for (const from of ['PROGRAMADO', 'CONFIRMADO', 'EN_RUTA']) {
    const r = await call(driver, 'POST', `driver-portal/services/${stopA}/advance`, { from });
    if (!r.ok) throw new Error(`avanzar desde ${from}: ${r.status} ${JSON.stringify(r.body)}`);
  }
  check('   avanza el servicio hasta RECOLECTANDO', stopStatus(stopA) === 'RECOLECTANDO', stopStatus(stopA));

  const weighingsBefore = Number(one(`select count(*) from weighings where vehicle_id = '${vehicleId}'`));
  const form = new FormData();
  form.append('manifestNumber', `CASO56-${stamp}`);
  form.append('discharges', JSON.stringify([{ wasteTypeId: ITEM, quantity: 1500, measurementUnitId: KG }]));
  form.append('photos', new Blob([PNG], { type: 'image/png' }), 'evidencia.png');
  const collected = await fetch(`${API}/driver-portal/services/${stopA}/collection`, {
    method: 'POST',
    headers: { cookie: driver.cookie, origin: 'http://localhost:5173' },
    body: form,
  });
  const collectedBody = await collected.json();
  check('3. El conductor registra la parada', collected.ok, collected.ok ? '' : `${collected.status} ${collectedBody?.message}`);
  check('   el servicio queda Completado (EJECUTADO), no pendiente de báscula', stopStatus(stopA) === 'EJECUTADO', stopStatus(stopA));
  check('   el portal del conductor lo muestra completado', collectedBody?.data?.status === 'EJECUTADO', collectedBody?.data?.status);
  const weighingsAfter = Number(one(`select count(*) from weighings where vehicle_id = '${vehicleId}'`));
  check('   no se abre viaje de báscula', weighingsAfter === weighingsBefore, `${weighingsBefore} → ${weighingsAfter}`);
  const afterDriver = orderState(first.id);
  check('4. La solicitud pasa a EN_EJECUCION', afterDriver.status === 'EN_EJECUCION', afterDriver.status);
  check('   con lo que registró el conductor como entregado (1500 kg de 2000)', afterDriver.deliveredKg === 1500, String(afterDriver.deliveredKg));
  const reason = one(`select reason from order_status_changes where order_id = '${first.id}' and to_status = 'EN_EJECUCION' order by changed_at desc limit 1`);
  check('   el historial dice "primer servicio completado"', reason === 'En ejecución: primer servicio completado', reason);
  const disposal = await call(driver, 'GET', 'driver-portal/disposal');
  check('   el conductor no ve aviso de báscula', disposal.ok && disposal.data?.status === 'NONE', JSON.stringify(disposal.data));

  const second = await createOrder(admin, `oficina ${stamp}`, 1000);
  created.push(second.id);
  const stopB = await schedule(admin, second.id, vehicleId, driverId, (stamp % 30) + 30);
  const enRoute = [];
  for (const from of ['PROGRAMADO', 'CONFIRMADO']) {
    const r = await call(driver, 'POST', `driver-portal/services/${stopB}/advance`, { from });
    enRoute.push(`${from}:${r.status}`);
  }
  check('5. Segundo servicio en ruta (el conductor no lo registra)', stopStatus(stopB) === 'EN_RUTA', `${stopStatus(stopB)} ${enRoute.join(' ')}`);
  const result = await call(admin, 'PATCH', `trip-stops/${stopB}/result`, {
    executionResult: 'EJECUTADO',
    servicesAttendedCount: 1,
    discharges: [{ wasteTypeId: ITEM, quantity: 1000, measurementUnitId: KG }],
  });
  check('   la oficina registra el resultado', result.ok, result.ok ? '' : `${result.status} ${result.body?.message}`);
  const manual = await call(admin, 'PATCH', `trip-stops/${stopB}/status`, { status: 'EJECUTADO' });
  check('6. La oficina lo marca Completado desde EN_RUTA', manual.ok && stopStatus(stopB) === 'EJECUTADO', manual.ok ? stopStatus(stopB) : `${manual.status} ${manual.body?.message}`);
  const afterManual = orderState(second.id);
  check('   la solicitud pasa a EN_EJECUCION con 1000 kg', afterManual.status === 'EN_EJECUCION' && afterManual.deliveredKg === 1000, JSON.stringify(afterManual));
  const closeSuggested = one(`select close_suggested_at is not null from orders where id = '${second.id}'`);
  check('   y se sugiere cerrarla (llegó a lo pedido)', closeSuggested === 't', closeSuggested);

  await setModules([...new Set([...original.filter((module) => module !== 'WASTE'), 'WEIGHING'])]);
  const third = await createOrder(admin, `bascula ${stamp}`, 500);
  created.push(third.id);
  const stopC = await schedule(admin, third.id, vehicleId, driverId, (stamp % 20) + 10);
  for (const from of ['PROGRAMADO', 'CONFIRMADO']) {
    await call(driver, 'POST', `driver-portal/services/${stopC}/advance`, { from });
  }
  const blocked = await call(admin, 'PATCH', `trip-stops/${stopC}/status`, { status: 'EJECUTADO' });
  check('7. Con Báscula se mantiene la regla: la oficina no completa un servicio en ruta', blocked.status === 409, `${blocked.status} ${blocked.body?.message ?? ''}`);
} catch (error) {
  check('Sin errores inesperados', false, String(error));
} finally {
  await setModules(original);
  const restored = (await call(superadmin, 'GET', `admin/organizations/${TEREW}/modules`)).data?.modules;
  check('Se restauran los módulos de terew', JSON.stringify(restored) === JSON.stringify(original), JSON.stringify(restored));
  for (const orderId of created) {
    sql(`update trip_stops set status = 'CANCELADO' where order_id = '${orderId}' and status not in ('EJECUTADO', 'CANCELADO')`);
    sql(`update orders set deleted_at = now() where id = '${orderId}'`);
  }
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
