import { login, call, sql, day, ADMIN, API } from './lib.mjs';

const stamp = Date.now().toString().slice(-6);
const orgName = `Caso 59 ${stamp}`;
const orgSlug = `caso59-${stamp}`;
const password = 'Estandar#2026x';
const driverEmail = `conductor.caso59.${stamp}@local.test`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'OK ' : 'FALLA'} ${name}${detail ? ` - ${detail}` : ''}`);
};
const one = (query) => sql(query)[0]?.[0] ?? null;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const CHECKLIST = { documents: true, maintenance: true, fuel: true, safetyKit: true };

async function createMember(session, orgId, prefix, role) {
  const email = `${prefix}.${stamp}@local.test`;
  const username = `${prefix}_${stamp}`;
  const created = await call(session, 'POST', 'members/account', {
    name: `Caso 59 ${prefix} ${stamp}`,
    username,
    email,
    role,
  });
  if (!created.ok) {
    throw new Error(`crear miembro ${prefix}: ${created.status} ${JSON.stringify(created.body)}`);
  }
  const memberId = created.data?.id ?? created.data?.member?.id;
  const passwordResult = await call(session, 'POST', `members/${memberId}/password`, {
    newPassword: password,
  });
  if (!passwordResult.ok) {
    throw new Error(`clave ${prefix}: ${passwordResult.status} ${JSON.stringify(passwordResult.body)}`);
  }
  return { email, memberId };
}

async function fetchBinary(session, path) {
  const response = await fetch(`${API}/${path}`, {
    headers: {
      origin: 'http://localhost:5173',
      ...(session?.cookie ? { cookie: session.cookie } : {}),
    },
  });
  return {
    ok: response.ok,
    status: response.status,
    contentType: response.headers.get('content-type') ?? '',
    buffer: Buffer.from(await response.arrayBuffer()),
  };
}

async function postCollection(driver, stopId, fields) {
  const form = new FormData();
  if (fields.manifestNumber !== undefined) form.append('manifestNumber', fields.manifestNumber);
  form.append('discharges', JSON.stringify(fields.discharges ?? []));
  if (fields.receivedByName !== undefined) form.append('receivedByName', fields.receivedByName);
  if (fields.receivedByDocument !== undefined) form.append('receivedByDocument', fields.receivedByDocument);
  (fields.photos ?? []).forEach((photo) => form.append('photos', new Blob([photo.data], { type: 'image/png' }), photo.name));
  if (fields.signature) {
    form.append('signature', new Blob([fields.signature.data], { type: 'image/png' }), fields.signature.name);
  }
  const response = await fetch(`${API}/driver-portal/services/${stopId}/collection`, {
    method: 'POST',
    headers: { cookie: driver.cookie, origin: 'http://localhost:5173' },
    body: form,
  });
  let body;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { ok: response.ok, status: response.status, body };
}

let orgId = null;
let admin = null;
let driver = null;
let vehicleId = null;
let driverId = null;
let itemId = null;
let unitId = null;
let docTypeId = null;
let vehicleTypeId = null;
const createdOrders = [];

try {
  const superadmin = await login(ADMIN.email, ADMIN.password);
  const createdOrg = await call(superadmin, 'POST', 'auth/organization/create', {
    name: orgName,
    slug: orgSlug,
    nit: `959${stamp}`,
  });
  orgId = createdOrg.body?.id ?? createdOrg.data?.id;
  check('1. El superadmin crea una empresa propia', createdOrg.ok && !!orgId, createdOrg.ok ? String(orgId) : `${createdOrg.status} ${JSON.stringify(createdOrg.body)}`);
  if (!orgId) throw new Error('Sin empresa');

  await call(superadmin, 'POST', 'auth/organization/set-active', { organizationId: orgId });
  const modulesSave = await call(superadmin, 'PUT', `admin/organizations/${orgId}/modules`, {
    modules: ['TMS_CORE', 'ORDERS', 'CUSTOMER_PORTAL'],
  });
  check('2. La empresa queda sin WASTE ni WEIGHING', modulesSave.ok, `${modulesSave.status} ${JSON.stringify(modulesSave.body).slice(0, 180)}`);

  const adminMember = await createMember(superadmin, orgId, 'admin', 'admin');
  admin = await login(adminMember.email, password, orgId);

  const driverSettings = await call(admin, 'GET', 'organization/settings/driver-app');
  check(
    '3. La empresa nueva trae la sección genérica de la app del conductor',
    driverSettings.ok &&
      driverSettings.data?.document?.mode === 'optional' &&
      driverSettings.data?.document?.label === 'Documento de soporte' &&
      driverSettings.data?.items === 'optional' &&
      driverSettings.data?.photos?.min === 1 &&
      driverSettings.data?.proofOfDelivery?.enabled === true &&
      driverSettings.data?.proofOfDelivery?.name === 'required',
    JSON.stringify(driverSettings.data ?? driverSettings.body).slice(0, 300),
  );

  vehicleTypeId = one(`select p.id from parameters p join parameter_types pt on pt.id = p.parameter_type_id where p.organization_id = '${orgId}' and pt.code = 'TIPO_VEHICULO' and p.code = 'CAMIONETA' and p.deleted_at is null limit 1`);
  unitId = one(`select p.id from parameters p join parameter_types pt on pt.id = p.parameter_type_id where p.organization_id = '${orgId}' and pt.code = 'UNIDAD_MEDIDA' and p.code = 'KG' and p.deleted_at is null limit 1`);
  docTypeId = one(`select p.id from parameters p join parameter_types pt on pt.id = p.parameter_type_id where p.organization_id = '${orgId}' and pt.code = 'TIPO_DOCUMENTO' and p.code = 'CC' and p.deleted_at is null limit 1`);

  const itemRes = await call(admin, 'POST', 'items', {
    code: `I59-${stamp}`,
    name: `Producto Caso 59 ${stamp}`,
    ordinario: true,
  });
  itemId = itemRes.data?.id;
  const clientRes = await call(admin, 'POST', 'clients', {
    code: `C59-${stamp}`,
    name: `Cliente Caso 59 ${stamp}`,
    document: `9${stamp}59`,
  });
  const clientId = clientRes.data?.id;
  if (clientId) sql(`update clients set siesa_verified = true where id = '${clientId}'`);
  const tariffRes = itemId && unitId ? await call(admin, 'POST', 'tariffs/items', {
    name: `Tarifa Caso 59 ${stamp}`,
    value: 1000,
    wasteTypeId: itemId,
    measurementUnitId: unitId,
  }) : null;
  const tariffId = tariffRes?.data?.id;
  if (clientId && tariffId) {
    sql(`insert into client_tariffs (organization_id, client_id, tariff_id, updated_at) values ('${orgId}', '${clientId}', '${tariffId}', now()) on conflict do nothing`);
  }

  const vehicleRes = await call(admin, 'POST', 'vehicles', {
    kind: 'VEHICLE',
    plate: `C59${stamp.slice(-3)}`,
    name: `Camión Caso 59 ${stamp}`,
    vehicleTypeId,
    capacityKg: 10000,
    requiresExitWeighing: false,
  });
  vehicleId = vehicleRes.data?.id;
  const driverRes = await call(admin, 'POST', 'drivers', {
    name: `Conductor Caso 59 ${stamp}`,
    email: driverEmail,
    typeDocument: 'CC',
    numberDocument: `1059${stamp}`,
  });
  driverId = driverRes.data?.id;
  if (driverId) {
    await call(admin, 'POST', `drivers/${driverId}/portal-access`, undefined);
    const driverPassword = await call(admin, 'POST', `drivers/${driverId}/portal-access/password`, { password });
    if (!driverPassword.ok) throw new Error(`clave conductor: ${driverPassword.status} ${JSON.stringify(driverPassword.body)}`);
  }
  if (driverId && vehicleId) {
    const assignment = await call(admin, 'POST', 'vehicle-assignments', { driverId, vehicleId });
    if (!assignment.ok) throw new Error(`asignación: ${assignment.status} ${JSON.stringify(assignment.body)}`);
  }
  check(
    '4. La empresa queda con vehículo, conductor, cliente, producto y tarifa',
    !!vehicleId && !!driverId && !!clientId && !!itemId && !!unitId && !!docTypeId && !!vehicleTypeId && !!tariffId,
    JSON.stringify({ vehicle: vehicleRes.status, driver: driverRes.status, item: itemRes.status, client: clientRes.status, unit: !!unitId, doc: !!docTypeId, vehicleType: !!vehicleTypeId, tariff: tariffRes?.status }),
  );

  const createOrder = async (label, minute) => {
    const created = await call(admin, 'POST', 'orders', {
      clientId,
      requesterDocumentTypeId: docTypeId,
      legalRepresentative: 'Representante Caso 59',
      legalRepresentativeDocument: '1000000',
      legalRepresentativeDocumentPlace: 'Cali',
      requesterName: `Cliente Caso 59 ${stamp}`,
      requesterDocumentNumber: `9${stamp}59`,
      requesterEmail: 'qa+caso59@local.test',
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
      observations: `Caso 59 ${label} ${stamp}`,
      dataProcessingAccepted: true,
      paymentTerms: 'CONTADO',
      creditStudyAuthorized: true,
      vehicleTypeId,
      items: [{ wasteTypeId: itemId, approximateQuantity: 100, measurementUnitId: unitId, tarifaResiduoId: tariffId }],
      generatorIds: [],
      manualTrips: 1,
    });
    if (!created.ok) throw new Error(`solicitud ${label}: ${created.status} ${JSON.stringify(created.body)}`);
    createdOrders.push(created.data.id);
    const scheduled = await call(admin, 'PATCH', `orders/${created.data.id}/confirm-scheduling`, {
      vehicles: [{
        vehicleId,
        driverId,
        driverName: `Conductor Caso 59 ${stamp}`,
        pickupDate: day(0),
        pickupTime: `06:${String(minute).padStart(2, '0')}`,
      }],
    });
    if (!scheduled.ok) throw new Error(`programar ${label}: ${scheduled.status} ${JSON.stringify(scheduled.body)}`);
    return one(`select id from trip_stops where order_id = '${created.data.id}' order by created_at desc limit 1`);
  };

  const advanceToCollecting = async (stopId) => {
    const departure = await call(driver, 'POST', `driver-portal/vehicle/${vehicleId}/departure`, {
      checklist: CHECKLIST,
      lat: 3.45,
      lng: -76.53,
    });
    if (!departure.ok && departure.status !== 409) {
      throw new Error(`salida vehículo: ${departure.status} ${JSON.stringify(departure.body)}`);
    }
    for (const from of ['PROGRAMADO', 'CONFIRMADO', 'EN_RUTA']) {
      const advanced = await call(driver, 'POST', `driver-portal/services/${stopId}/advance`, { from });
      if (!advanced.ok) throw new Error(`avanzar desde ${from}: ${advanced.status} ${JSON.stringify(advanced.body)}`);
    }
    if (one(`select status from trip_stops where id = '${stopId}'`) !== 'RECOLECTANDO') {
      throw new Error('El servicio no quedó en RECOLECTANDO');
    }
  };

  driver = await login(driverEmail, password);
  const profile = await call(driver, 'GET', 'driver-portal/profile');
  check(
    '5. El perfil del conductor trae los módulos sin WASTE ni WEIGHING',
    profile.ok &&
      Array.isArray(profile.data?.organization?.modules) &&
      profile.data.organization.modules.includes('TMS_CORE') &&
      !profile.data.organization.modules.includes('WASTE') &&
      !profile.data.organization.modules.includes('WEIGHING'),
    JSON.stringify(profile.data?.organization?.modules ?? profile.body).slice(0, 220),
  );
  check(
    '   el perfil incluye la sección genérica de la app',
    profile.data?.organization?.driverApp?.document?.mode === 'optional' &&
      profile.data?.organization?.driverApp?.items === 'optional',
    JSON.stringify(profile.data?.organization?.driverApp).slice(0, 220),
  );

  const disposal = await call(driver, 'GET', 'driver-portal/disposal');
  check('6. Sin WEIGHING, disposal responde 403', disposal.status === 403, `${disposal.status} ${JSON.stringify(disposal.body).slice(0, 180)}`);

  const firstStop = await createOrder('generic', (Number(stamp) % 20) + 10);
  check('7. La solicitud crea una parada programada', !!firstStop, firstStop ?? 'sin parada');

  const serviceWasteTypes = await call(driver, 'GET', `driver-portal/services/${firstStop}/waste-types`);
  check(
    '8. Sin WASTE, los productos del servicio son todos los activos de la empresa',
    serviceWasteTypes.ok && (serviceWasteTypes.data ?? []).some((item) => item.id === itemId),
    JSON.stringify(serviceWasteTypes.data ?? serviceWasteTypes.body).slice(0, 260),
  );

  await advanceToCollecting(firstStop);
  const collected = await postCollection(driver, firstStop, {
    discharges: [],
    receivedByName: `Laura Caso 59 ${stamp}`,
    receivedByDocument: `CC ${stamp}`,
    photos: [{ name: 'evidencia.png', data: PNG }],
    signature: { name: 'firma.png', data: PNG },
  });
  const collection = collected.body?.data?.collection;
  check(
    '9. La parada se registra sin documento ni productos y queda EJECUTADO',
    collected.ok &&
      collected.body?.data?.status === 'EJECUTADO' &&
      one(`select status from trip_stops where id = '${firstStop}'`) === 'EJECUTADO',
    `${collected.status} ${JSON.stringify(collected.body?.data?.status ?? collected.body?.message).slice(0, 220)}`,
  );
  check(
    '   guarda quien recibe, su documento y la firma',
    collection?.manifestNumber === null &&
      collection?.receivedByName === `Laura Caso 59 ${stamp}` &&
      collection?.receivedByDocument === `CC ${stamp}` &&
      !!collection?.signature?.id &&
      (collection?.discharges ?? []).length === 0,
    JSON.stringify({ collection, manifestNumber: collection?.manifestNumber }).slice(0, 360),
  );

  const signatureId = collection?.signature?.id;
  const signatureDownload = signatureId
    ? await fetchBinary(driver, `driver-portal/services/${firstStop}/collection/photos/${signatureId}`)
    : null;
  check(
    '10. La firma se descarga por la ruta de evidencias del conductor',
    !!signatureDownload &&
      signatureDownload.ok &&
      signatureDownload.contentType.includes('image/png') &&
      signatureDownload.buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
    signatureDownload ? `${signatureDownload.status} ${signatureDownload.contentType} ${signatureDownload.buffer.length} bytes` : 'sin firma',
  );
  const adminSignature = signatureId
    ? await fetchBinary(admin, `schedule/services/${firstStop}/collection/photos/${signatureId}`)
    : null;
  check(
    '11. La firma se descarga desde la agenda de la empresa',
    !!adminSignature && adminSignature.ok && adminSignature.contentType.includes('image/png'),
    adminSignature ? `${adminSignature.status} ${adminSignature.contentType} ${adminSignature.buffer.length} bytes` : 'sin firma',
  );

  const secondStop = await createOrder('required document', (Number(stamp) % 20) + 30);
  await advanceToCollecting(secondStop);
  const settingsUpdate = await call(admin, 'PUT', 'organization/settings/driver-app', {
    ...driverSettings.data,
    document: { mode: 'required', label: 'Número de remesa' },
  });
  check(
    '12. El administrador exige el documento con una etiqueta propia',
    settingsUpdate.ok && settingsUpdate.data?.document?.mode === 'required' && settingsUpdate.data?.document?.label === 'Número de remesa',
    `${settingsUpdate.status} ${JSON.stringify(settingsUpdate.data?.document ?? settingsUpdate.body).slice(0, 220)}`,
  );

  const missingDocument = await postCollection(driver, secondStop, {
    discharges: [],
    receivedByName: `Laura Caso 59 ${stamp}`,
    photos: [{ name: 'evidencia.png', data: PNG }],
    signature: { name: 'firma.png', data: PNG },
  });
  check(
    '13. Sin el documento obligatorio responde 400 con la etiqueta configurada',
    missingDocument.status === 400 && /Número de remesa/i.test(String(missingDocument.body?.message ?? '')),
    `${missingDocument.status} ${JSON.stringify(missingDocument.body?.message ?? missingDocument.body).slice(0, 260)}`,
  );
  check(
    '   la parada sigue en RECOLECTANDO',
    one(`select status from trip_stops where id = '${secondStop}'`) === 'RECOLECTANDO',
    String(one(`select status from trip_stops where id = '${secondStop}'`)),
  );

  const documentCatalog = await call(admin, 'GET', 'parameters?parameterTypeCode=DOCUMENTO_VEHICULO');
  const documentEntries = Array.isArray(documentCatalog.data) ? documentCatalog.data : [];
  const documentCodes = documentEntries.map((entry) => entry.code);
  const documentEntry = (code) => documentEntries.find((entry) => entry.code === code);
  check(
    '14. La empresa nueva trae SOAT y tecnomecánica obligatorios con vencimiento, sin póliza ambiental',
    documentCatalog.ok &&
      documentCodes.includes('SOAT') &&
      documentCodes.includes('TECNOMECANICA') &&
      !documentCodes.includes('POLIZA_AMBIENTAL') &&
      documentEntry('SOAT')?.attributes?.required === true &&
      documentEntry('SOAT')?.attributes?.requiresExpiry === true &&
      documentEntry('TECNOMECANICA')?.attributes?.required === true &&
      documentEntry('TECNOMECANICA')?.attributes?.requiresExpiry === true,
    `${documentCatalog.status} ${JSON.stringify(documentCodes)}`,
  );

  const vehicleDocuments = await call(admin, 'GET', `vehicles/${vehicleId}`);
  const vehicleDocumentCodes = (vehicleDocuments.data?.documents ?? []).map((document) => document.type);
  check(
    '15. Los documentos del vehículo no incluyen la póliza ambiental',
    vehicleDocuments.ok &&
      vehicleDocumentCodes.length === 2 &&
      vehicleDocumentCodes.includes('SOAT') &&
      vehicleDocumentCodes.includes('TECNOMECANICA') &&
      !vehicleDocumentCodes.includes('POLIZA_AMBIENTAL'),
    `${vehicleDocuments.status} ${JSON.stringify(vehicleDocumentCodes)}`,
  );

  const customChecklist = [
    { key: 'documents', label: 'Documentos al día' },
    { key: 'luces', label: 'Luces revisadas' },
  ];
  const checklistSettings = await call(admin, 'PUT', 'organization/settings/driver-app', {
    ...settingsUpdate.data,
    checklist: customChecklist,
  });
  const configuredProfile = await call(driver, 'GET', 'driver-portal/profile');
  check(
    '16. La lista de salida configurada llega al perfil del conductor',
    checklistSettings.ok &&
      configuredProfile.ok &&
      (configuredProfile.data?.organization?.driverApp?.checklist ?? []).some((item) => item.key === 'luces'),
    `${checklistSettings.status}/${configuredProfile.status} ${JSON.stringify(configuredProfile.data?.organization?.driverApp?.checklist ?? configuredProfile.body).slice(0, 220)}`,
  );

  sql(`delete from vehicle_departures where organization_id = '${orgId}' and vehicle_id = '${vehicleId}'`);
  const configuredDeparture = await call(driver, 'POST', `driver-portal/vehicle/${vehicleId}/departure`, {
    checklist: { documents: true, luces: true },
    lat: 3.45,
    lng: -76.53,
  });
  check(
    '17. Una salida con la lista configurada se acepta',
    configuredDeparture.ok &&
      configuredDeparture.data?.departure?.checklist?.documents === true &&
      configuredDeparture.data?.departure?.checklist?.luces === true,
    `${configuredDeparture.status} ${JSON.stringify(configuredDeparture.data?.departure?.checklist ?? configuredDeparture.body).slice(0, 220)}`,
  );

  const extraChecklist = await call(driver, 'POST', `driver-portal/vehicle/${vehicleId}/departure`, {
    checklist: { documents: true, luces: true, extra: true },
    lat: 3.45,
    lng: -76.53,
  });
  check(
    '18. Una salida con una clave de más responde 400',
    extraChecklist.status === 400,
    `${extraChecklist.status} ${JSON.stringify(extraChecklist.body?.message ?? extraChecklist.body).slice(0, 220)}`,
  );
} catch (error) {
  check('Sin errores inesperados', false, String(error));
} finally {
  for (const orderId of createdOrders) {
    sql(`update trip_stops set status = 'CANCELADO' where order_id = '${orderId}' and status not in ('EJECUTADO', 'CANCELADO')`);
    sql(`update orders set deleted_at = now() where id = '${orderId}'`);
  }
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
