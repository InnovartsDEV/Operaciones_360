// Grupo 1: flota y rutas. Transportadora, zona, tripulante, hoja de vida,
// ruta fija con 2 paradas y varios residuos, y una exclusión de ruta.
import { login, step, save, state, sql, ORG, ADMIN, day, TARIFA_RESIDUO, TARIFA_VEHICULO, CLIENTE_TARIFA_RESIDUO } from './lib.mjs';

const admin = await login(ADMIN.email, ADMIN.password, ORG);

const VEH = 'PRB101';
const [[vehicleId]] = sql(`select id from vehicles where plate = '${VEH}' and deleted_at is null`);
const [[driverId]] = sql(`select id from drivers where name = 'Conductor Prueba A' and deleted_at is null`);
const [[siteId]] = sql(`select id from disposal_sites where deleted_at is null and active order by code limit 1`);
// Clientes con tarifas de residuo activas (son los que pueden recibir servicios).
const clients = sql(`select c.id, string_agg(distinct tr.waste_type_id::text, ',') from clients c
  join ${CLIENTE_TARIFA_RESIDUO} ctr on ctr.client_id = c.id
  join ${TARIFA_RESIDUO} tr on tr.id = ctr.tarifa_residuo_id and tr.status = 'ACTIVA' and tr.deleted_at is null
  where c.deleted_at is null and c.is_active group by c.id order by count(*) desc limit 2`)
  .map(([id, wastes]) => ({ id, wasteTypeIds: wastes.split(',') }));
save('clients', clients);
save('vehicleId', vehicleId);
save('driverId', driverId);

// Transportadora con teléfono y correo.
if (!state.carrierId) {
  const r = await step('transportadora', admin, 'POST', 'transportation-companies', {
    name: 'Transportes Prueba Estándar S.A.S.',
    typeDocument: 'NIT',
    numberDocument: '900123456-7',
    country: 'Colombia',
    deparment: 'Bolívar',
    city: 'Cartagena',
    address: 'Cra 1 # 2-3',
    phones: [{ type: 'CELULAR', countryCode: '+57', phone: '3001234567' }],
    emails: [{ type: 'PRINCIPAL', email: 'operaciones@transportes-prueba.test' }],
  });
  save('carrierId', r.data.id);
}

// Zona con subzona.
if (!state.zoneId) {
  const z = await step('zona', admin, 'POST', 'zones', { code: 'Z-NORTE', name: 'Zona Norte (prueba)' });
  save('zoneId', z.data.id);
  const s = await step('subzona', admin, 'POST', 'zones', { code: 'Z-NORTE-1', name: 'Norte 1 (prueba)', parentId: z.data.id });
  save('subzoneId', s.data.id);
}

// Tripulante ligado a un conductor.
if (!state.crewMemberId) {
  const c = await step('tripulante', admin, 'POST', 'driver-crew-members', {
    name: 'Ayudante Prueba', documentNumber: '1012345678', role: 'Ayudante', driverId,
  });
  save('crewMemberId', c.data.id);
}

// Hoja de vida del vehículo, con capacidad en texto (caso a convertir en D3).
await step('hoja de vida', admin, 'PUT', `vehicles/${vehicleId}/technical-sheet`, {
  plate: VEH, brand: 'Chevrolet', line: 'NPR', modelYear: 2019, color: 'Blanco',
  serviceType: 'Particular', vehicleClass: 'Camión', bodyType: 'Furgón', fuelType: 'Diésel',
  capacity: '4.500 kg', doors: 2, ownerName: 'Bioger S.A.S.', transitAuthority: 'Cartagena',
});

// Ruta fija con 2 paradas, varios residuos, tripulación, zona y celda.
if (!state.fixedRouteId) {
  const r = await step('ruta fija 2 paradas', admin, 'POST', 'fixed-routes', {
    vehicleId, driverId, disposalSiteId: siteId, zoneId: state.subzoneId,
    name: 'Ruta prueba estándar', weekdays: ['Lun', 'Mié', 'Vie'],
    startDate: day(0), endDate: day(90),
    stops: clients.map((c, i) => ({
      clientId: c.id, address: `Calle ${10 + i} # 5-0${i}`, lat: 10.39 + i / 100, lng: -75.48 - i / 100,
      wasteTypeIds: c.wasteTypeIds,
    })),
    crew: [{ name: 'Ayudante Ruta', documentNumber: '1098765432', role: 'Ayudante' }],
  });
  save('fixedRouteId', r.data.id);
}

// Exclusión de la primera parada en el próximo lunes de la ruta.
const [[stopId]] = sql(`select id from fixed_route_stops where fixed_route_id = '${state.fixedRouteId}' order by "order" limit 1`);
let monday = 1;
while (new Date(`${day(monday)}T00:00:00Z`).getUTCDay() !== 1) monday++;
await step('exclusión de parada', admin, 'POST', 'route-schedule/exclude', {
  fixedRouteStopId: stopId, date: day(monday), reason: 'Cliente cerrado por festivo (prueba)',
}, { allowFail: true });

console.log('Grupo 1 listo:', JSON.stringify({ carrier: state.carrierId, zone: state.zoneId, route: state.fixedRouteId }));
