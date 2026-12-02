// Comprobación de D3 · recursos, contra la API real (puerto 3001).
// Escribe por la API y revisa en la base que cada dato quede en su tabla nueva.
import { login, call, sql, ORG, ADMIN, API, CONFIGURACION_EJES } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const stamp = Date.now().toString().slice(-6);
const plate = `D3${stamp.slice(-4)}`;

const sqlFails = (query) => {
  try {
    sql(query);
    return false;
  } catch {
    return true;
  }
};

async function upload(session, path, expiresAt) {
  const form = new FormData();
  form.append('expiresAt', expiresAt);
  form.append('file', new Blob(['%PDF-1.4\n%prueba D3\n'], { type: 'application/pdf' }), 'prueba-d3.pdf');
  const res = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: { origin: 'http://localhost:5173', cookie: session.cookie },
    body: form,
  });
  const body = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, body, data: body?.data ?? body };
}

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

// --- F3.1 · carriers ---------------------------------------------------------------
const carrier = await call(bioger, 'POST', 'transportation-companies', {
  name: `Transportadora prueba D3 ${stamp}`,
  typeDocument: 'NIT',
  numberDocument: `90${stamp}1`,
  country: 'Colombia',
  deparment: 'Valle del Cauca',
  city: 'Cali',
  address: 'Calle 1',
  isOwnFleet: true,
  phones: [{ type: 'CELULAR', countryCode: '+57', phone: '3001234567' }],
  emails: [{ type: 'PRINCIPAL', email: `d3-${stamp}@prueba.test` }],
});
check('BIOGER crea una transportadora', carrier.ok, carrier.ok ? '' : JSON.stringify(carrier.body).slice(0, 200));
if (carrier.ok) {
  check('La API devuelve isOwnFleet', carrier.data.isOwnFleet === true, String(carrier.data.isOwnFleet));
  const [[own]] = sql(`select is_own_fleet from carriers where id = '${carrier.data.id}'`);
  check('Queda en carriers con is_own_fleet', own === 't', own);
  const [[phones]] = sql(`select count(*) from carrier_phones where carrier_id = '${carrier.data.id}'`);
  const [[emails]] = sql(`select count(*) from carrier_emails where carrier_id = '${carrier.data.id}'`);
  check('Sus teléfonos y correos quedan en carrier_phones y carrier_emails', phones === '1' && emails === '1', `${phones} ${emails}`);
  const edited = await call(bioger, 'PATCH', `transportation-companies/${carrier.data.id}`, { isOwnFleet: false });
  check('Se puede editar isOwnFleet', edited.ok && edited.data.isOwnFleet === false, String(edited.status));
  const untouched = await call(bioger, 'PATCH', `transportation-companies/${carrier.data.id}`, { city: 'Palmira' });
  check('Editar otro campo no cambia isOwnFleet', untouched.ok && untouched.data.isOwnFleet === false, String(untouched.data?.isOwnFleet));
  const removed = await call(bioger, 'DELETE', `transportation-companies/${carrier.data.id}`);
  check('BIOGER borra la transportadora de prueba', removed.ok, String(removed.status));
}

// --- F3.2 y F3.5 · vehículo con documentos en resource_documents ------------------
const [[axleId]] = sql(`select id from ${CONFIGURACION_EJES} x where organization_id = '${ORG}' and deleted_at is null and active order by designacion limit 1`);
const vehicle = await call(bioger, 'POST', 'vehicles', {
  plate,
  name: `Vehículo prueba D3 ${stamp}`,
  axleConfigurationId: axleId,
  tareWeight: 5000,
});
check('BIOGER crea un vehículo', vehicle.ok, vehicle.ok ? '' : JSON.stringify(vehicle.body).slice(0, 200));
let vehicleId;
if (vehicle.ok) {
  vehicleId = vehicle.data.id;
  check('Sin documentos, el semáforo marca SIN_DOCUMENTO', vehicle.data.documents.every((d) => d.status === 'SIN_DOCUMENTO'), JSON.stringify(vehicle.data.documents.map((d) => d.status)));

  const soat = await upload(bioger, `vehicles/${vehicleId}/documents/SOAT`, '2030-01-15');
  check('BIOGER sube el SOAT', soat.ok, soat.ok ? '' : JSON.stringify(soat.body).slice(0, 200));
  const [[type, expires, by, owner]] = sql(`select type, to_char(expires_at, 'YYYY-MM-DD'), uploaded_by, num_nonnulls(vehicle_id, driver_id, carrier_id) from resource_documents where vehicle_id = '${vehicleId}'`);
  check('El documento queda en resource_documents, ligado solo al vehículo', type === 'SOAT' && expires === '2030-01-15' && by === 'STAFF' && owner === '1', `${type} ${expires} ${by} ${owner}`);

  const read = await call(bioger, 'GET', `vehicles/${vehicleId}`);
  const soatView = read.data?.documents?.find((d) => d.type === 'SOAT');
  check('El semáforo lo lee como VIGENTE con su archivo y fecha', soatView?.status === 'VIGENTE' && soatView.hasFile && soatView.expiresAt === '2030-01-15' && soatView.fileName === 'prueba-d3.pdf', JSON.stringify(soatView));
  check('uploadedAt sale como instante ISO', typeof soatView?.uploadedAt === 'string' && /Z$/.test(soatView.uploadedAt), soatView?.uploadedAt);

  const soon = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const replaced = await upload(bioger, `vehicles/${vehicleId}/documents/SOAT`, soon);
  const replacedView = replaced.data?.documents?.find((d) => d.type === 'SOAT');
  const [[count]] = sql(`select count(*) from resource_documents where vehicle_id = '${vehicleId}' and type = 'SOAT'`);
  check('Reemplazar el SOAT deja una sola fila y el semáforo pasa a POR_VENCER', replaced.ok && count === '1' && replacedView?.status === 'POR_VENCER', `${count} ${replacedView?.status}`);

  const file = await fetch(`${API}/vehicles/${vehicleId}/documents/SOAT/file`, { headers: { cookie: bioger.cookie } });
  check('El archivo se descarga', file.ok && (file.headers.get('content-type') ?? '').includes('pdf'), `${file.status} ${file.headers.get('content-type')}`);

  const tecno = await upload(bioger, `vehicles/${vehicleId}/documents/TECNOMECANICA`, '2020-01-01');
  const tecnoView = tecno.data?.documents?.find((d) => d.type === 'TECNOMECANICA');
  check('Un documento vencido sale VENCIDO', tecnoView?.status === 'VENCIDO', tecnoView?.status);

  const removedDoc = await call(bioger, 'DELETE', `vehicles/${vehicleId}/documents/SOAT`);
  const [[left]] = sql(`select string_agg(type, ',') from resource_documents where vehicle_id = '${vehicleId}'`);
  check('Quitar el SOAT borra solo esa fila', removedDoc.ok && left === 'TECNOMECANICA', left);
}

// --- F3.1 · vehicle_assignments ------------------------------------------------------
const [[driverId]] = sql(`select id from drivers where organization_id = '${ORG}' and client_id is null and deleted_at is null and is_active order by number_document limit 1`);
if (vehicleId) {
  const assign = await call(bioger, 'POST', 'vehicle-assignments', { driverId, vehicleId });
  check('BIOGER asigna un conductor al vehículo', assign.ok, assign.ok ? '' : JSON.stringify(assign.body).slice(0, 200));
  if (assign.ok) {
    const [[n]] = sql(`select count(*) from vehicle_assignments where id = '${assign.data.id}'`);
    check('La asignación queda en vehicle_assignments', n === '1', n);
    const gone = await call(bioger, 'DELETE', `vehicle-assignments/${assign.data.id}`);
    check('BIOGER quita la asignación de prueba', gone.ok, String(gone.status));
  }
}

// --- F3.1 · crew_members -------------------------------------------------------------
const crew = await call(bioger, 'POST', 'driver-crew-members', { name: `Auxiliar D3 ${stamp}`, documentNumber: `55${stamp}` });
check('BIOGER registra un auxiliar', crew.ok, crew.ok ? '' : JSON.stringify(crew.body).slice(0, 200));
if (crew.ok) {
  const [[n]] = sql(`select count(*) from crew_members where id = '${crew.data.id}'`);
  check('El auxiliar queda en crew_members', n === '1', n);
  await call(bioger, 'DELETE', `driver-crew-members/${crew.data.id}`);
}

// --- Equipos sin placa (Gan Dynamic) ----------------------------------------------
const code = `EQ-${stamp}`;
const machineId = sql(`insert into vehicles (organization_id, internal_code, name, usage_unit, capacity_m3, updated_at) values ('${ORG}', '${code}', 'Retroexcavadora prueba D3', 'HOURS', 1.2, now()) returning id`)[0][0];
check('La base acepta un equipo sin placa con código interno, medido en horas', !!machineId, machineId);
check('Sin placa ni código interno, la base lo rechaza (CHECK)', sqlFails(`insert into vehicles (organization_id, name, updated_at) values ('${ORG}', 'Sin identificación', now())`));
check('El código interno no se repite en la misma empresa', sqlFails(`insert into vehicles (organization_id, internal_code, updated_at) values ('${ORG}', '${code}', now())`));
const list = await call(bioger, 'GET', 'vehicles');
const machine = list.data?.find?.((v) => v.id === machineId);
check('La lista de vehículos sigue respondiendo con un equipo sin placa', list.ok && !!machine && machine.plate === null, `${list.status} ${machine?.plate}`);
const one = await call(bioger, 'GET', `vehicles/${machineId}`);
check('El detalle del equipo sin placa responde', one.ok, String(one.status));
const [[ownerParty]] = sql(`insert into parties (organization_id, role, name, document_type_id, document_number, updated_at) select '${ORG}', 'OWNER', 'Propietario prueba D3', document_type_id, '66${stamp}', now() from parties where document_type_id is not null limit 1 returning id`);
sql(`update vehicles set owner_party_id = '${ownerParty}' where id = '${machineId}'`);
const [[ownerRole]] = sql(`select p.role from vehicles v join parties p on p.id = v.owner_party_id where v.id = '${machineId}'`);
check('Un equipo puede tener propietario (parties con role OWNER)', ownerRole === 'OWNER', ownerRole);
sql(`update vehicles set deleted_at = now(), owner_party_id = null where id = '${machineId}'`);
sql(`delete from parties where id = '${ownerParty}'`);

check('Un documento con dos dueños se rechaza (CHECK)', !vehicleId || sqlFails(`insert into resource_documents (organization_id, vehicle_id, driver_id, type, storage_path, file_name, mime_type, updated_at) values ('${ORG}', '${vehicleId}', '${driverId}', 'X', 'x', 'x', 'x', now())`));
check('Un documento de conductor se acepta', (() => {
  const [[id]] = sql(`insert into resource_documents (organization_id, driver_id, type, storage_path, file_name, mime_type, expires_at, updated_at) values ('${ORG}', '${driverId}', 'LICENCIA', 'x.pdf', 'x.pdf', 'application/pdf', '2030-01-01', now()) returning id`);
  sql(`delete from resource_documents where id = '${id}'`);
  return !!id;
})());

// --- F3.4 · scales.location_id ------------------------------------------------------
const [[scaleId]] = sql(`select id from scales where organization_id = '${ORG}' and deleted_at is null order by code limit 1`);
const [[locationId]] = sql(`select id from locations where organization_id = '${ORG}' and deleted_at is null order by code limit 1`);
sql(`update scales set location_id = '${locationId}' where id = '${scaleId}'`);
const scales = await call(bioger, 'GET', 'scales');
check('Las básculas siguen respondiendo con sede asignada', scales.ok, String(scales.status));
sql(`update scales set location_id = null where id = '${scaleId}'`);

// --- H11 · catálogos de la flota en el núcleo --------------------------------------
const core = await call(bioger, 'GET', 'vehicles/catalogs');
const waste = await call(bioger, 'GET', 'waste-requests/catalogs');
check('BIOGER obtiene los catálogos de flota del núcleo', core.ok, String(core.status));
check(
  'Son los mismos tipos de vehículo y configuraciones de ejes que daba residuos',
  JSON.stringify(core.data?.vehicleType) === JSON.stringify(waste.data?.vehicleType) &&
    JSON.stringify(core.data?.axleConfiguration) === JSON.stringify(waste.data?.axleConfiguration),
  `${core.data?.vehicleType?.length}/${waste.data?.vehicleType?.length} ${core.data?.axleConfiguration?.length}/${waste.data?.axleConfiguration?.length}`,
);
const org = await call(bioger, 'POST', 'auth/organization/create', { name: `Empresa Prueba D3 ${stamp}`, slug: `prueba-d3-${stamp}`, nit: `803${stamp}` });
if (org.ok) {
  const nueva = await login(ADMIN.email, ADMIN.password, org.body.id);
  const nc = await call(nueva, 'GET', 'vehicles/catalogs');
  const nw = await call(nueva, 'GET', 'waste-requests/catalogs');
  check('H11: una empresa sin WASTE obtiene los catálogos de flota', nc.ok && Array.isArray(nc.data?.vehicleType), String(nc.status));
  check('Y sigue sin acceso a los catálogos de residuos', nw.status === 403, String(nw.status));

  // --- F3.7 · qué exige cada empresa al registrar un equipo ---------------------
  const fs = await call(nueva, 'GET', 'organization/fleet-settings');
  check(
    'Una empresa nueva no exige placa, ejes ni tara',
    fs.ok && fs.data.requiresPlate === false && fs.data.requiresAxleConfiguration === false && fs.data.requiresTareWeight === false,
    JSON.stringify(fs.data),
  );
  const machine = await call(nueva, 'POST', 'vehicles', {
    internalCode: `RET-${stamp}`,
    name: 'Retroexcavadora',
    usageUnit: 'HOURS',
    capacityM3: 1.2,
    requiresExitWeighing: false,
  });
  check(
    'La empresa nueva registra una máquina sin placa, ejes ni tara',
    machine.ok && machine.data.plate === null && machine.data.internalCode === `RET-${stamp}` && machine.data.usageUnit === 'HOURS' && machine.data.capacityM3 === 1.2,
    machine.ok ? JSON.stringify({ p: machine.data.plate, c: machine.data.internalCode, u: machine.data.usageUnit, m3: machine.data.capacityM3 }) : JSON.stringify(machine.body).slice(0, 200),
  );
  const nothing = await call(nueva, 'POST', 'vehicles', { name: 'Sin identificación', requiresExitWeighing: false });
  check('Sin placa ni código interno la API responde 400', nothing.status === 400, String(nothing.status));
  const repeated = await call(nueva, 'POST', 'vehicles', { internalCode: `RET-${stamp}`, requiresExitWeighing: false });
  check('El código interno repetido responde 409', repeated.status === 409, `${repeated.status} ${JSON.stringify(repeated.body?.message ?? '')}`);
  const truck = await call(nueva, 'POST', 'vehicles', { plate: `gd${stamp.slice(-4)}`, name: 'Tractocamión', requiresExitWeighing: false });
  check('También registra un tractocamión con placa y sin tara', truck.ok && truck.data.usageUnit === 'KILOMETERS', truck.ok ? truck.data.plate : JSON.stringify(truck.body).slice(0, 200));
  if (machine.ok) {
    const noPlate = await call(nueva, 'PATCH', `vehicles/${machine.data.id}`, { internalCode: null });
    check('No deja una máquina sin placa y sin código', noPlate.status === 400, String(noPlate.status));
  }

  const forbidden = await call(nueva, 'PATCH', `admin/organizations/${org.body.id}/fleet-settings`, { requiresTareWeight: true });
  const changed = await call(bioger, 'PATCH', `admin/organizations/${org.body.id}/fleet-settings`, { requiresTareWeight: true });
  check('El superadmin activa la tara para esa empresa', changed.ok && changed.data.requiresTareWeight === true && changed.data.requiresPlate === false, `${forbidden.status} ${JSON.stringify(changed.data)}`);
  const noTare = await call(nueva, 'POST', 'vehicles', { internalCode: `VOL-${stamp}`, requiresExitWeighing: false });
  check('Con la tara activada, la empresa ya no registra un equipo sin tara', noTare.status === 400, `${noTare.status} ${JSON.stringify(noTare.body?.message ?? '')}`);
  const withTare = await call(nueva, 'POST', 'vehicles', { internalCode: `VOL-${stamp}`, tareWeight: 9000, requiresExitWeighing: false });
  check('Con tara sí lo registra', withTare.ok, String(withTare.status));
} else {
  check('Crear organización nueva', false, JSON.stringify(org.body).slice(0, 200));
}

// --- F3.7 · Bioger sigue exigiendo todo ----------------------------------------------
const bfs = await call(bioger, 'GET', 'organization/fleet-settings');
check(
  'BIOGER exige placa, configuración de ejes y tara, como antes',
  bfs.ok && bfs.data.requiresPlate && bfs.data.requiresAxleConfiguration && bfs.data.requiresTareWeight,
  JSON.stringify(bfs.data),
);
const bNoTare = await call(bioger, 'POST', 'vehicles', { plate: `BT${stamp.slice(-4)}`, axleConfigurationId: axleId });
check('BIOGER no registra un vehículo sin tara', bNoTare.status === 400, `${bNoTare.status} ${JSON.stringify(bNoTare.body?.message ?? '')}`);
const bNoAxle = await call(bioger, 'POST', 'vehicles', { plate: `BA${stamp.slice(-4)}`, tareWeight: 5000 });
check('BIOGER no registra un vehículo sin configuración de ejes', bNoAxle.status === 400, `${bNoAxle.status} ${JSON.stringify(bNoAxle.body?.message ?? '')}`);
const bNoPlate = await call(bioger, 'POST', 'vehicles', { internalCode: `BX-${stamp}`, axleConfigurationId: axleId, tareWeight: 5000 });
check('BIOGER no registra un vehículo sin placa', bNoPlate.status === 400, `${bNoPlate.status} ${JSON.stringify(bNoPlate.body?.message ?? '')}`);
if (vehicleId) await call(bioger, 'DELETE', `vehicles/${vehicleId}`);

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
