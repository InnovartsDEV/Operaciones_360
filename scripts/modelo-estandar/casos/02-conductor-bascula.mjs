// Grupo 2: conductor y báscula, por los flujos reales.
// Deja: salida de vehículo, salida de ruta fija, servicios en CONFIRMADO / EN_RUTA / PENDIENTE_INGRESO,
// un viaje de báscula PENDIENTE_INGRESO, otro EN_PLANTA con descarga confirmada por el conductor.
import { login, step, call, save, state, sql, ORG, ADMIN, day, API, TARIFA_RESIDUO, TARIFA_VEHICULO, CLIENTE_TARIFA_RESIDUO } from './lib.mjs';

const admin = await login(ADMIN.email, ADMIN.password, ORG);
const PW = 'Conductor#2026x';
const KG = sql(`select p.id from parameters p join parameter_types pt on pt.id = p.parameter_type_id where p.code = 'KG' limit 1`)[0][0];
const today = day(0);

// --- Conductores con acceso al portal, por el flujo oficial del administrador ---
async function driverSession(driverName, email) {
  const [[driverId, currentEmail]] = sql(`select id, coalesce(email, '') from drivers where name = '${driverName}' and deleted_at is null`);
  if (currentEmail !== email) {
    await step(`correo de ${driverName}`, admin, 'PATCH', `drivers/${driverId}`, { email });
  }
  await step(`acceso portal ${driverName}`, admin, 'POST', `drivers/${driverId}/portal-access`, undefined, { allowFail: true });
  await step(`clave portal ${driverName}`, admin, 'POST', `drivers/${driverId}/portal-access/password`, { password: PW });
  return { driverId, session: await login(email, PW) };
}
const A = await driverSession('Conductor Prueba A', 'conductor.a@local.test');
const B = await driverSession('Conductor Prueba B', 'conductor.b@local.test');

const vehA = state.vehicleId; // PRB101
const [[vehB]] = sql(`select id from vehicles where plate = 'PRB202' and deleted_at is null`);
await step('asignar PRB101 a conductor A', admin, 'POST', 'vehicle-assignments', { driverId: A.driverId, vehicleId: vehA }, { allowFail: true });

// --- Residuos y tratamientos según las tarifas activas de cada cliente ---
const [garcia, cardenas] = state.clients;
const tariffs = (clientId) => sql(`select t.waste_type_id, t.tratamiento_id from ${CLIENTE_TARIFA_RESIDUO} ctr
  join ${TARIFA_RESIDUO} t on t.id = ctr.tarifa_residuo_id
  join tipo_residuo r on r.id = t.waste_type_id and r.active and r.deleted_at is null
  where t.status = 'ACTIVA' and ctr.client_id = '${clientId}'`)
  .map(([wasteTypeId, treatmentId]) => ({ wasteTypeId, treatmentId }));
const garciaWastes = tariffs(garcia.id);
const cardenasWastes = tariffs(cardenas.id);

// Generador para GARCIA (no tiene); CARDENAS ya tiene.
let garciaGen = sql(`select generador_id from cliente_generador where client_id = '${garcia.id}' limit 1`)[0]?.[0];
if (!garciaGen) {
  const types = await call(admin, 'GET', `weighing/clients/${garcia.id}/generators/document-types`);
  const docType = (types.data.items ?? types.data)[0];
  const g = await step('generador GARCIA', admin, 'POST', `weighing/clients/${garcia.id}/generators`, {
    name: 'Sede Principal GARCIA (prueba)', documentTypeId: docType.id, documentNumber: '73123456',
  });
  garciaGen = g.data.id;
}
const [[cardenasGen]] = sql(`select generador_id from cliente_generador where client_id = '${cardenas.id}' limit 1`);

// --- Servicios del día (puntuales) ---
async function service(name, vehicleId, driverId, clientId, wastes, time) {
  const r = await step(name, admin, 'POST', 'scheduled-services', {
    vehicleId, driverId, clientId, serviceDate: today, pickupTime: time,
    label: `${name} (prueba estándar)`, estimatedLoad: 500, priority: 'MEDIA',
    crew: [{ name: 'Ayudante Servicio', documentNumber: '1077777777', role: 'Ayudante' }],
    wasteTypeIds: wastes.map((w) => w.wasteTypeId),
  });
  return r.data.id;
}
if (!state.services) {
  save('services', {
    a1: await service('servicio A1 GARCIA 2 residuos', vehA, A.driverId, garcia.id, garciaWastes, '08:00'),
    a2: await service('servicio A2 CARDENAS', vehA, A.driverId, cardenas.id, cardenasWastes, '09:00'),
    a3: await service('servicio A3 queda EN_RUTA', vehA, A.driverId, cardenas.id, cardenasWastes, '11:00'),
    b1: await service('servicio B1 GARCIA', vehB, B.driverId, garcia.id, garciaWastes.slice(0, 1), '08:30'),
    b2: await service('servicio B2 queda CONFIRMADO', vehB, B.driverId, cardenas.id, cardenasWastes, '10:30'),
  });
}
const S = state.services;

// --- Ruta fija corre hoy: se agrega el día de hoy a la ruta ---
const codes = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const todayCode = codes[new Date(`${today}T12:00:00Z`).getUTCDay()];
await step('ruta fija también hoy', admin, 'PATCH', `fixed-routes/${state.fixedRouteId}`, {
  weekdays: [...new Set(['Lun', 'Mié', 'Vie', todayCode])],
});

// --- Conductor A: salida del vehículo, inicio de ruta fija ---
const checklist = { documents: true, maintenance: true, fuel: true, safetyKit: true };
await step('salida vehículo PRB101', A.session, 'POST', `driver-portal/vehicle/${vehA}/departure`, { checklist, lat: 10.40, lng: -75.50 }, { allowFail: true });
await step('salida vehículo PRB202', B.session, 'POST', `driver-portal/vehicle/${vehB}/departure`, { checklist, lat: 10.41, lng: -75.51 }, { allowFail: true });
await step('iniciar ruta fija', A.session, 'POST', `driver-portal/routes/${state.fixedRouteId}/start`, { crewConfirmed: true, checklist, lat: 10.40, lng: -75.50 }, { allowFail: true });

// --- Avance de estados ---
async function advanceTo(session, serviceId, target) {
  const order = ['PROGRAMADO', 'CONFIRMADO', 'EN_RUTA', 'RECOLECTANDO'];
  for (;;) {
    const [[status]] = sql(`select status from scheduled_services where id = '${serviceId}'`);
    if (status === target || order.indexOf(status) >= order.indexOf(target)) return status;
    await step(`avanzar ${serviceId.slice(-6)} desde ${status}`, session, 'POST', `driver-portal/services/${serviceId}/advance`, { from: status });
  }
}

// Foto mínima (PNG 1x1) para la evidencia de recolección.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
async function collect(session, serviceId, wastes, manifest, kg) {
  const [[status]] = sql(`select status from scheduled_services where id = '${serviceId}'`);
  if (status !== 'RECOLECTANDO') return;
  const form = new FormData();
  form.append('manifestNumber', manifest);
  form.append('discharges', JSON.stringify(wastes.map((w, i) => ({ wasteTypeId: w.wasteTypeId, quantity: kg + i * 50, measurementUnitId: KG }))));
  form.append('photos', new Blob([PNG], { type: 'image/png' }), 'evidencia.png');
  const res = await fetch(`${API}/driver-portal/services/${serviceId}/collection`, {
    method: 'POST', headers: { cookie: session.cookie, origin: 'http://localhost:5173' }, body: form,
  });
  console.log(`${res.ok ? '✔' : '✘'} ${res.status} recolección ${serviceId.slice(-6)} — ${res.ok ? 'ok' : (await res.text()).slice(0, 300)}`);
  if (!res.ok) throw new Error('Falló la recolección');
}

await advanceTo(A.session, S.a1, 'RECOLECTANDO');
await collect(A.session, S.a1, garciaWastes, 'MAN-PRB-0001', 300);
await advanceTo(A.session, S.a2, 'RECOLECTANDO');
await collect(A.session, S.a2, cardenasWastes, 'MAN-PRB-0002', 200);
await advanceTo(A.session, S.a3, 'EN_RUTA');
await advanceTo(B.session, S.b1, 'RECOLECTANDO');
await collect(B.session, S.b1, garciaWastes.slice(0, 1), 'MAN-PRB-0003', 150);
await advanceTo(B.session, S.b2, 'CONFIRMADO');

// --- Báscula: viaje de A pasa a EN_PLANTA; el de B queda PENDIENTE_INGRESO ---
const [[tripA, tripAStatus]] = sql(`select id, status from disposal_trips where vehicle_id = '${vehA}' and service_date = '${today}' order by created_at desc limit 1`);
save('tripA', tripA);
const [[scaleId]] = sql(`select id from scales where deleted_at is null and active order by code limit 1`);
if (tripAStatus === 'PENDIENTE_INGRESO') {
  await step('entrada báscula viaje A', admin, 'POST', `weighing/trips/${tripA}/entry`, {
    scaleId, weight: 12500, observations: 'Entrada de prueba estándar', confirmOverCapacity: true,
    entries: [
      ...garciaWastes.map((w) => ({ scheduledServiceId: S.a1, wasteTypeId: w.wasteTypeId, clientId: garcia.id, generatorId: garciaGen, treatmentId: w.treatmentId, manifestNumber: 'MAN-PRB-0001' })),
      ...cardenasWastes.map((w) => ({ scheduledServiceId: S.a2, wasteTypeId: w.wasteTypeId, clientId: cardenas.id, generatorId: cardenasGen, treatmentId: w.treatmentId, manifestNumber: 'MAN-PRB-0002' })),
    ],
  });
}
await step('conductor A confirma descarga', A.session, 'POST', `driver-portal/disposal/${tripA}/unload`, { lat: 10.42, lng: -75.52 }, { allowFail: true });

const [[tripB]] = sql(`select id from disposal_trips where vehicle_id = '${vehB}' and service_date = '${today}' order by created_at desc limit 1`);
save('tripB', tripB);

console.log('Estados:', sql(`select t.ticket_number, t.status, t.unloaded_source from disposal_trips t where t.id in ('${tripA}', '${tripB}')`).map((r) => r.join(' ')).join(' | '));
console.log('Servicios:', sql(`select status, count(*) from scheduled_services where label like '%(prueba estándar)' group by status`).map((r) => r.join(':')).join(' '));
