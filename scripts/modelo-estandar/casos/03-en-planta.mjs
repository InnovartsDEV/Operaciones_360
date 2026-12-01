// Grupo 3: viaje de báscula que queda EN_PLANTA (vehículo que exige pesaje de salida),
// con descarga confirmada por el conductor y sin pesaje de salida todavía.
import { login, step, call, save, state, sql, ORG, ADMIN, day, API, TARIFA_RESIDUO, TARIFA_VEHICULO, CLIENTE_TARIFA_RESIDUO } from './lib.mjs';

const admin = await login(ADMIN.email, ADMIN.password, ORG);
const PW = 'Conductor#2026x';
const today = day(0);
const KG = sql(`select p.id from parameters p join parameter_types pt on pt.id = p.parameter_type_id where p.code = 'KG' limit 1`)[0][0];

const [[vehId, requiresExit]] = sql(`select id, requires_exit_weighing from vehicles where plate = 'BGR360' and deleted_at is null`);
if (requiresExit !== 't') throw new Error('BGR360 debería exigir pesaje de salida');
const [[driverId, driverEmail]] = sql(`select d.id, coalesce(d.email, '') from drivers d where d.name = 'Carlos Andrés Rojas' and d.deleted_at is null`);
// Carlos ya tiene usuario de portal: se usa su correo de usuario y el admin le fija la clave.
const [[email]] = sql(`select u.email from users u where u.id = (select user_id from drivers where id = '${driverId}')`);
await step('acceso portal Carlos', admin, 'POST', `drivers/${driverId}/portal-access`, undefined, { allowFail: true });
await step('clave portal Carlos', admin, 'POST', `drivers/${driverId}/portal-access/password`, { password: PW });
const driver = await login(email, PW);

const cardenas = state.clients[1];
const [[wasteTypeId, treatmentId]] = sql(`select t.waste_type_id, t.tratamiento_id from ${CLIENTE_TARIFA_RESIDUO} ctr
  join ${TARIFA_RESIDUO} t on t.id = ctr.tarifa_residuo_id
  join tipo_residuo r on r.id = t.waste_type_id and r.active and r.deleted_at is null
  where t.status = 'ACTIVA' and ctr.client_id = '${cardenas.id}' limit 1`);
const [[generatorId]] = sql(`select generador_id from cliente_generador where client_id = '${cardenas.id}' limit 1`);

if (!state.serviceC1) {
  const r = await step('servicio C1 BGR360', admin, 'POST', 'scheduled-services', {
    vehicleId: vehId, driverId, clientId: cardenas.id, serviceDate: today, pickupTime: '07:30',
    label: 'servicio C1 en planta (prueba estándar)', estimatedLoad: 800, wasteTypeIds: [wasteTypeId],
  });
  save('serviceC1', r.data.id);
}
const svc = state.serviceC1;

const checklist = { documents: true, maintenance: true, fuel: true, safetyKit: true };
await step('salida vehículo BGR360', driver, 'POST', `driver-portal/vehicle/${vehId}/departure`, { checklist, lat: 10.43, lng: -75.53 }, { allowFail: true });
for (;;) {
  const [[status]] = sql(`select status from scheduled_services where id = '${svc}'`);
  if (!['PROGRAMADO', 'CONFIRMADO', 'EN_RUTA'].includes(status)) break;
  await step(`avanzar C1 desde ${status}`, driver, 'POST', `driver-portal/services/${svc}/advance`, { from: status });
}
const [[status]] = sql(`select status from scheduled_services where id = '${svc}'`);
if (status === 'RECOLECTANDO') {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const form = new FormData();
  form.append('manifestNumber', 'MAN-PRB-0004');
  form.append('discharges', JSON.stringify([{ wasteTypeId, quantity: 650, measurementUnitId: KG }]));
  form.append('photos', new Blob([PNG], { type: 'image/png' }), 'evidencia.png');
  const res = await fetch(`${API}/driver-portal/services/${svc}/collection`, { method: 'POST', headers: { cookie: driver.cookie, origin: 'http://localhost:5173' }, body: form });
  console.log(`${res.ok ? '✔' : '✘'} ${res.status} recolección C1 — ${res.ok ? 'ok' : (await res.text()).slice(0, 300)}`);
}

const [[tripId, tripStatus]] = sql(`select id, status from disposal_trips where vehicle_id = '${vehId}' and service_date = '${today}' order by created_at desc limit 1`);
save('tripC', tripId);
const [[scaleId]] = sql(`select id from scales where deleted_at is null and active order by code limit 1`);
if (tripStatus === 'PENDIENTE_INGRESO') {
  await step('entrada báscula viaje C', admin, 'POST', `weighing/trips/${tripId}/entry`, {
    scaleId, weight: 15200, confirmOverCapacity: true,
    entries: [{ scheduledServiceId: svc, wasteTypeId, clientId: cardenas.id, generatorId, treatmentId, manifestNumber: 'MAN-PRB-0004', declaredKg: 640 }],
  });
}
await step('Carlos confirma descarga', driver, 'POST', `driver-portal/disposal/${tripId}/unload`, { lat: 10.44, lng: -75.54 }, { allowFail: true });
console.log('Viaje C:', sql(`select ticket_number, status, unloaded_source from disposal_trips where id = '${tripId}'`)[0].join(' '));
