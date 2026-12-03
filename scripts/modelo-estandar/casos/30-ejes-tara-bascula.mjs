import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const stamp = String(Date.now()).slice(-7);
const modules = (id, list) => call(bioger, 'PUT', `admin/organizations/${id}/modules`, { modules: list });

const [[table]] = sql(`select (to_regclass('organization_fleet_settings') is null)::text`);
check('organization_fleet_settings ya no existe', table === 'true', table);
const axles = await call(bioger, 'GET', 'axle-configurations');
check('BIOGER, con báscula, conserva las configuraciones de ejes', axles.ok, String(axles.status));
const catalogs = await call(bioger, 'GET', 'vehicles/catalogs');
check('Y sus catálogos las traen', catalogs.data?.axleConfiguration?.length > 0, String(catalogs.data?.axleConfiguration?.length));

const slug = `bascula-${stamp}`;
const org = await call(bioger, 'POST', 'auth/organization/create', { name: `Empresa ${slug}`, slug, nit: `806${stamp}` });
check('Crear la empresa de prueba', org.ok, String(org.status));
const id = org.body.id;
await modules(id, ['TMS_CORE']);
await call(bioger, 'POST', 'auth/organization/set-active', { organizationId: ORG });
const nueva = await login(ADMIN.email, ADMIN.password, id);

const hidden = await call(nueva, 'GET', 'axle-configurations');
check('Sin báscula no hay acceso a configuraciones de ejes', hidden.status === 403, String(hidden.status));
const truck = await call(nueva, 'POST', 'vehicles', { plate: `CA${stamp.slice(-4)}`, capacityKg: 8000, tareWeight: 5000, requiresExitWeighing: false });
check('Sin báscula registra un vehículo con su capacidad y sin guardar la tara', truck.ok && truck.data.capacityKg === 8000 && truck.data.tareWeight === null, JSON.stringify(truck.data?.tareWeight ?? truck.body).slice(0, 200));
const day = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
const availability = await call(nueva, 'GET', `vehicles/${truck.data?.id}/availability?date=${day}`);
check('La disponibilidad usa la capacidad del vehículo', JSON.stringify(availability.body).includes('8000'), `${availability.status} ${JSON.stringify(availability.body).slice(0, 200)}`);

await modules(id, ['TMS_CORE', 'WEIGHING']);
const noTare = await call(nueva, 'POST', 'vehicles', { plate: `CB${stamp.slice(-4)}`, requiresExitWeighing: false });
check('Con báscula la tara es obligatoria', noTare.status === 400, `${noTare.status} ${JSON.stringify(noTare.body?.message ?? '')}`);
const shown = await call(nueva, 'GET', 'axle-configurations');
check('Con báscula aparecen las configuraciones de ejes', shown.ok, String(shown.status));

const [[requestId]] = sql(`select id from orders where organization_id = '${ORG}' and status = 'PENDIENTE_COTIZACION' and requires_transport and deleted_at is null limit 1`) ?? [[]];
if (requestId) {
  const trips = await call(bioger, 'PATCH', `waste-requests/${requestId}/trips`, { trips: 2 });
  check('Con báscula los viajes no se escriben a mano en la cotización', trips.status === 400, String(trips.status));
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
