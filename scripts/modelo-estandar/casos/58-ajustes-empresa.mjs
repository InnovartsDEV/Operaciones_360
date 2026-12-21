import { inflateSync } from 'node:zlib';
import { login, call, sql, day, ORG, ADMIN, API } from './lib.mjs';

const stamp = Date.now().toString().slice(-6);
const orgName = `Caso 58 ${stamp}`;
const orgSlug = `caso58-${stamp}`;
const password = 'Estandar#2026x';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'OK ' : 'FALLA'} ${name}${detail ? ` - ${detail}` : ''}`);
};

async function fetchBinary(session, method, path, body) {
  const response = await fetch(`${API}/${path}`, {
    method,
    headers: {
      origin: 'http://localhost:5173',
      ...(session?.cookie ? { cookie: session.cookie } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    ok: response.ok,
    status: response.status,
    contentType: response.headers.get('content-type') ?? '',
    buffer: Buffer.from(await response.arrayBuffer()),
  };
}

function decodePdfText(content) {
  const out = [];
  const token = /\[([^\]]*)\]\s*TJ|<([0-9A-Fa-f]+)>\s*Tj|\(((?:\\.|[^\\)])*)\)\s*Tj/g;
  for (const match of content.matchAll(token)) {
    if (match[1]) {
      for (const hex of match[1].matchAll(/<([0-9A-Fa-f]+)>/g)) {
        out.push(Buffer.from(hex[1], 'hex').toString('latin1'));
      }
    } else if (match[2]) {
      out.push(Buffer.from(match[2], 'hex').toString('latin1'));
    } else if (match[3]) {
      out.push(match[3].replace(/\\([()\\])/g, '$1'));
    }
  }
  return out.join('');
}

function pdfText(buffer) {
  const raw = buffer.toString('latin1');
  const chunks = [];
  let cursor = 0;
  while (cursor < raw.length) {
    const start = raw.indexOf('stream', cursor);
    if (start === -1) break;
    const lineEnd = raw.indexOf('\n', start);
    if (lineEnd === -1) break;
    const end = raw.indexOf('endstream', lineEnd);
    if (end === -1) break;
    let payload = buffer.subarray(lineEnd + 1, end);
    if (payload[payload.length - 1] === 10) payload = payload.subarray(0, payload.length - 1);
    if (payload[payload.length - 1] === 13) payload = payload.subarray(0, payload.length - 1);
    try {
      chunks.push(decodePdfText(inflateSync(payload).toString('latin1')));
    } catch {
      chunks.push(decodePdfText(payload.toString('latin1')));
    }
    cursor = end + 'endstream'.length;
  }
  return chunks.join('\n');
}

async function createMember(session, orgId, prefix, role) {
  const email = `${prefix}.${stamp}@local.test`;
  const username = `${prefix}_${stamp}`;
  const created = await call(session, 'POST', 'members/account', {
    name: `Caso 58 ${prefix} ${stamp}`,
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

try {
  const superadmin = await login(ADMIN.email, ADMIN.password);
  const createdOrg = await call(superadmin, 'POST', 'auth/organization/create', {
    name: orgName,
    slug: orgSlug,
    nit: `958${stamp}`,
  });
  const orgId = createdOrg.body?.id ?? createdOrg.data?.id;
  check('1. El superadmin crea una empresa propia', createdOrg.ok && !!orgId, createdOrg.ok ? String(orgId) : `${createdOrg.status} ${JSON.stringify(createdOrg.body)}`);
  if (!orgId) throw new Error('Sin empresa');

  await call(superadmin, 'POST', 'auth/organization/set-active', { organizationId: orgId });

  const adminMember = await createMember(superadmin, orgId, 'admin', 'admin');
  const admin = await login(adminMember.email, password, orgId);

  const sequencesRead = await call(admin, 'GET', 'organization/settings/sequences');
  check(
    '2. Un administrador lee los valores genéricos de consecutivos',
    sequencesRead.ok && sequencesRead.data?.orderFolio?.prefix === 'SOL' && sequencesRead.data?.serviceNumber?.prefix === 'SRV' && sequencesRead.data?.proposalFolio?.prefix === 'PRG' && sequencesRead.data?.weighingTicket?.digits === 1,
    JSON.stringify(sequencesRead.data ?? sequencesRead.body).slice(0, 300),
  );

  const sequencesSave = await call(admin, 'PUT', 'organization/settings/sequences', {
    ...sequencesRead.data,
    orderFolio: { ...sequencesRead.data.orderFolio, prefix: 'GD' },
  });
  check(
    '3. El administrador guarda consecutivos',
    sequencesSave.ok && sequencesSave.data?.orderFolio?.prefix === 'GD',
    `${sequencesSave.status} ${JSON.stringify(sequencesSave.body).slice(0, 220)}`,
  );

  const invalidSequence = await call(admin, 'PUT', 'organization/settings/sequences', {
    orderFolio: { prefix: 'GD', digits: 5, includeYear: false, resetYearly: true, startAt: 1 },
  });
  check(
    '4. El guardado rechaza reinicio anual sin año',
    invalidSequence.status === 400 && /reinicio anual/i.test(JSON.stringify(invalidSequence.body)),
    `${invalidSequence.status} ${JSON.stringify(invalidSequence.body).slice(0, 220)}`,
  );

  const lowerPrefix = await call(admin, 'PUT', 'organization/settings/sequences', {
    ...sequencesSave.data,
    serviceNumber: { ...sequencesSave.data.serviceNumber, prefix: 'gdsrv' },
  });
  check('4b. El prefijo en minúsculas se guarda en mayúsculas', lowerPrefix.ok && lowerPrefix.data?.serviceNumber?.prefix === 'GDSRV', `${lowerPrefix.status} ${JSON.stringify(lowerPrefix.data?.serviceNumber ?? lowerPrefix.body).slice(0, 160)}`);

  const ticketBefore = await call(admin, 'GET', 'organization/settings/ticket');
  check('5. Tiquete sin Báscula responde 403', ticketBefore.status === 403, `${ticketBefore.status} ${JSON.stringify(ticketBefore.body).slice(0, 180)}`);

  const driverRead = await call(admin, 'GET', 'organization/settings/driver-app');
  check(
    '6. Un administrador lee los valores genéricos de la app del conductor',
    driverRead.ok && driverRead.data?.document?.mode === 'optional' && driverRead.data?.document?.label === 'Documento de soporte' && driverRead.data?.items === 'optional' && driverRead.data?.photos?.min === 1 && driverRead.data?.proofOfDelivery?.enabled === true && driverRead.data?.proofOfDelivery?.name === 'required' && driverRead.data?.proofOfDelivery?.document === 'optional' && driverRead.data?.proofOfDelivery?.signature === 'optional',
    JSON.stringify(driverRead.data ?? driverRead.body).slice(0, 350),
  );

  const driverSave = await call(admin, 'PUT', 'organization/settings/driver-app', {
    ...driverRead.data,
    photos: { min: 2 },
  });
  check('7. El administrador guarda la app del conductor', driverSave.ok && driverSave.data?.photos?.min === 2, `${driverSave.status} ${JSON.stringify(driverSave.body).slice(0, 220)}`);

  const modules = await call(superadmin, 'PUT', `admin/organizations/${orgId}/modules`, {
    modules: ['TMS_CORE', 'WEIGHING', 'ORDERS'],
  });
  check('8. Se activa Báscula y Solicitudes en la empresa', modules.ok, `${modules.status} ${JSON.stringify(modules.body).slice(0, 180)}`);

  const ticketRead = await call(admin, 'GET', 'organization/settings/ticket');
  check('9. Con Báscula el administrador lee el tiquete', ticketRead.ok && ticketRead.data?.texts?.stageEntry === 'Pesaje de entrada', `${ticketRead.status} ${JSON.stringify(ticketRead.body).slice(0, 220)}`);

  const ticketSave = await call(admin, 'PUT', 'organization/settings/ticket', {
    ...ticketRead.data,
    texts: { ...ticketRead.data.texts, footerNote: 'Gracias por su visita' },
  });
  check('10. El administrador guarda el tiquete', ticketSave.ok && ticketSave.data?.texts?.footerNote === 'Gracias por su visita', `${ticketSave.status} ${JSON.stringify(ticketSave.body).slice(0, 220)}`);

  const year = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric' }).format(new Date());
  const currentSequences = (await call(admin, 'GET', 'organization/settings/sequences')).data;
  const yearlySequences = await call(admin, 'PUT', 'organization/settings/sequences', {
    ...currentSequences,
    orderFolio: { prefix: 'GD', digits: 5, includeYear: true, resetYearly: true, startAt: 1 },
  });
  check('11. Se configuran los consecutivos con prefijo, año y reinicio anual', yearlySequences.ok && yearlySequences.data?.orderFolio?.prefix === 'GD' && yearlySequences.data?.orderFolio?.includeYear === true, `${yearlySequences.status} ${JSON.stringify(yearlySequences.body).slice(0, 220)}`);

  const clientRes = await call(admin, 'POST', 'clients', {
    code: `C58-${stamp}`,
    name: `Cliente Caso 58 ${stamp}`,
    document: `9${stamp}58`,
  });
  const clientId = clientRes.data?.id;
  if (clientId) sql(`update clients set siesa_verified = true where id = '${clientId}'`);
  const itemRes = await call(admin, 'POST', 'items', {
    code: `I58-${stamp}`,
    name: `Producto Caso 58 ${stamp}`,
    ordinario: true,
  });
  const itemId = itemRes.data?.id;
  const unitId = sql(`select p.id from parameters p join parameter_types pt on pt.id = p.parameter_type_id where p.organization_id = '${orgId}' and pt.code = 'UNIDAD_MEDIDA' and p.code = 'KG' and p.deleted_at is null limit 1`)[0]?.[0];
  const docTypeId = sql(`select p.id from parameters p join parameter_types pt on pt.id = p.parameter_type_id where p.organization_id = '${orgId}' and pt.code = 'TIPO_DOCUMENTO' and p.code = 'CC' and p.deleted_at is null limit 1`)[0]?.[0];
  const vehicleTypeId = sql(`select p.id from parameters p join parameter_types pt on pt.id = p.parameter_type_id where p.organization_id = '${orgId}' and pt.code = 'TIPO_VEHICULO' and p.code = 'CAMIONETA' and p.deleted_at is null limit 1`)[0]?.[0];
  const tariffRes = itemId && unitId ? await call(admin, 'POST', 'tariffs/items', {
    name: `Tarifa Caso 58 ${stamp}`,
    value: 1000,
    wasteTypeId: itemId,
    measurementUnitId: unitId,
  }) : null;
  const tariffId = tariffRes?.data?.id;
  if (clientId && tariffId) sql(`insert into client_tariffs (organization_id, client_id, tariff_id, updated_at) values ('${orgId}', '${clientId}', '${tariffId}', now()) on conflict do nothing`);
  check('12. La empresa queda lista para crear solicitudes', !!clientId && !!itemId && !!unitId && !!docTypeId && !!vehicleTypeId && !!tariffId, JSON.stringify({ client: clientRes.status, item: itemRes.status, unitId: !!unitId, docTypeId: !!docTypeId, vehicleTypeId: !!vehicleTypeId, tariff: tariffRes?.status }));

  const orderBody = {
    clientId,
    requesterDocumentTypeId: docTypeId,
    legalRepresentative: 'Representante Caso 58',
    legalRepresentativeDocument: '1000000',
    legalRepresentativeDocumentPlace: 'Cali',
    requesterName: 'Cliente Caso 58',
    requesterDocumentNumber: `9${stamp}58`,
    requesterEmail: 'qa+caso58@local.test',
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
    observations: `Caso 58 ${stamp}`,
    dataProcessingAccepted: true,
    paymentTerms: 'CONTADO',
    creditStudyAuthorized: true,
    vehicleTypeId,
    items: [{ wasteTypeId: itemId, approximateQuantity: 1, measurementUnitId: unitId, tarifaResiduoId: tariffId }],
    generatorIds: [],
    manualTrips: 1,
  };
  const firstOrder = await call(admin, 'POST', 'orders', orderBody);
  const secondOrder = await call(admin, 'POST', 'orders', orderBody);
  check(
    '13. Con prefijo, año y reinicio dos solicitudes dan códigos seguidos',
    firstOrder.ok && secondOrder.ok && firstOrder.data?.folio === `GD-${year}-00001` && secondOrder.data?.folio === `GD-${year}-00002`,
    `${firstOrder.status}/${secondOrder.status} ${firstOrder.data?.folio ?? JSON.stringify(firstOrder.body).slice(0, 180)} ${secondOrder.data?.folio ?? ''}`,
  );
  const counterScopeKey = sql(`select scope_key from sequence_counters where organization_id = '${orgId}' and scope = 'ORDER_FOLIO'`)[0]?.[0];
  check('14. El consecutivo anual usa el año como scopeKey', counterScopeKey === year, String(counterScopeKey));

  const startAtSequences = await call(admin, 'PUT', 'organization/settings/sequences', {
    ...yearlySequences.data,
    orderFolio: { ...yearlySequences.data.orderFolio, startAt: 500 },
  });
  const thirdOrder = await call(admin, 'POST', 'orders', orderBody);
  check(
    '15. startAt 500 hace que la siguiente solicitud sea la 500',
    startAtSequences.ok && thirdOrder.ok && thirdOrder.data?.folio === `GD-${year}-00500`,
    `${startAtSequences.status}/${thirdOrder.status} ${thirdOrder.data?.folio ?? JSON.stringify(thirdOrder.body).slice(0, 220)}`,
  );

  const invalidStart = await call(admin, 'PUT', 'organization/settings/sequences', {
    orderFolio: { prefix: 'GD', digits: 5, includeYear: true, resetYearly: true, startAt: 0 },
  });
  check('16. Un número inicial inválido responde 400', invalidStart.status === 400, `${invalidStart.status} ${JSON.stringify(invalidStart.body).slice(0, 180)}`);

  const bioger = await login(ADMIN.email, ADMIN.password, ORG);
  const [[sourceId]] = sql(`
    select o.id from orders o join clients c on c.id = o.client_id
    where o.organization_id = '${ORG}' and o.deleted_at is null and o.requires_transport and c.siesa_verified
      and exists (select 1 from order_line_wastes w join order_lines l on l.id = w.order_line_id where l.order_id = o.id and w.treatment_id is not null)
    order by o.folio limit 1`);
  const source = sourceId ? (await call(bioger, 'GET', `orders/${sourceId}`)).data : null;
  if (source) {
    const bioOrder = await call(bioger, 'POST', 'orders', {
      clientId: source.clientId,
      requesterDocumentTypeId: source.requesterDocumentTypeId,
      requesterDocumentNumber: source.requesterDocumentNumber,
      requesterRut: source.requesterRut,
      requesterName: source.requesterName,
      requesterEmail: source.requesterEmail,
      requesterPhone: source.requesterPhone,
      legalRepresentative: source.legalRepresentative ?? 'Representante Caso 58',
      legalRepresentativeDocument: source.legalRepresentativeDocument ?? '1000000',
      legalRepresentativeDocumentPlace: source.legalRepresentativeDocumentPlace ?? 'Cali',
      isPublicUtility: true,
      nuapCode: 'NUAP-C58',
      contractType: 'PUBLIC',
      items: source.items.map((item) => ({
        wasteTypeId: item.wasteTypeId,
        approximateQuantity: item.approximateQuantity,
        measurementUnitId: item.measurementUnitId,
        tarifaResiduoId: item.tarifaResiduoId,
        treatmentId: item.treatmentId,
        disposalSiteId: item.disposalSiteId,
      })),
      requiresTransport: true,
      vehicleTypeId: source.vehicleTypeId,
      axleConfigurationId: source.axleConfigurationId,
      pickupAddress: source.pickupAddress,
      pickupDepartment: source.pickupDepartment,
      pickupCity: source.pickupCity,
      pickupStartDate: source.pickupStartDate?.slice(0, 10),
      pickupWeekdays: source.pickupWeekdays ?? [],
      observations: `Caso 58 ${stamp}`,
      dataProcessingAccepted: true,
      paymentTerms: 'CONTADO',
      creditStudyAuthorized: true,
    });
    check('17. BIOGER sigue dando códigos PAB-', bioOrder.ok && /^PAB-\d{5}$/.test(bioOrder.data?.folio ?? ''), `${bioOrder.status} ${bioOrder.data?.folio ?? JSON.stringify(bioOrder.body).slice(0, 220)}`);
    if (bioOrder.ok) sql(`update orders set deleted_at = now() where id = '${bioOrder.data.id}'`);
  } else {
    check('17. BIOGER sigue dando códigos PAB-', false, 'Sin solicitud de origen en BIOGER');
  }

  const invalidSection = await call(admin, 'GET', 'organization/settings/otra');
  check('18. Una sección inválida responde 400', invalidSection.status === 400, String(invalidSection.status));

  const noSettingsRole = await call(superadmin, 'POST', 'roles', {
    role: `sin_ajustes_${stamp}`,
    permission: { wasteRequest: ['read'] },
  });
  const noSettingsMember = await createMember(superadmin, orgId, 'sinajustes', `sin_ajustes_${stamp}`);
  const noSettingsUser = await login(noSettingsMember.email, password, orgId);
  const noSettingsRead = await call(noSettingsUser, 'GET', 'organization/settings/sequences');
  check('19. Rol sin organizationSettings recibe 403 al leer', noSettingsRole.ok && noSettingsRead.status === 403, `${noSettingsRead.status} ${JSON.stringify(noSettingsRead.body).slice(0, 200)}`);

  const readerRole = await call(superadmin, 'POST', 'roles', {
    role: `lector_ajustes_${stamp}`,
    permission: { organizationSettings: ['read'] },
  });
  const readerMember = await createMember(superadmin, orgId, 'lectorajustes', `lector_ajustes_${stamp}`);
  const reader = await login(readerMember.email, password, orgId);
  const readerGet = await call(reader, 'GET', 'organization/settings/sequences');
  const readerPut = await call(reader, 'PUT', 'organization/settings/sequences', readerGet.data ?? {});
  check('20. Rol con read lee pero no guarda consecutivos (403)', readerRole.ok && readerGet.ok && readerPut.status === 403, `${readerGet.status}/${readerPut.status} ${JSON.stringify(readerPut.body).slice(0, 200)}`);

  const audit = await call(admin, 'GET', 'audit-logs?entityType=OrganizationSetting&limit=20');
  const auditItems = audit.data?.items ?? [];
  check(
    '21. Queda una entrada de auditoría de OrganizationSetting',
    audit.ok && auditItems.some((item) => item.entityType === 'OrganizationSetting' && item.action === 'organizationsetting.updated'),
    `${audit.status} ${JSON.stringify(audit.data).slice(0, 300)}`,
  );
  const prefixChange = auditItems
    .map((item) => item.metadata?.changes?.serviceNumber)
    .find((change) => change?.to?.prefix === 'GDSRV');
  check(
    '22. La auditoría guarda el valor anterior y el nuevo',
    prefixChange?.from?.prefix === 'SRV',
    JSON.stringify(prefixChange ?? auditItems.map((item) => Object.keys(item.metadata ?? {}))).slice(0, 300),
  );

  const preview = await fetchBinary(admin, 'POST', 'organization/settings/ticket/preview', ticketSave.data);
  check(
    '23. El ejemplo del tiquete es un PDF con la nota final',
    preview.ok && preview.contentType.includes('application/pdf') && preview.buffer.subarray(0, 5).toString('latin1') === '%PDF-' && pdfText(preview.buffer).includes('Gracias por su visita'),
    `${preview.status} ${preview.contentType} ${preview.buffer.length} bytes`,
  );

  const biogerLogo = sql(`select logo from organization where slug = 'bioger'`)[0]?.[0] ?? '';
  check(
    '24. BIOGER tiene logo PNG o JPEG en la marca',
    /^data:image\/(png|jpeg);base64,/.test(biogerLogo) && biogerLogo.length > 1000,
    `${biogerLogo.slice(0, 22)} ${biogerLogo.length} caracteres`,
  );

  const biogerTrip = sql(`
    select w.id,
      case
        when w.status = 'FINALIZADO' and coalesce(w.net_weight_method::text, '') = 'ENTRADA_TARA' and w.tare_weight is not null then 'exit'
        when w.status = 'FINALIZADO' and coalesce(w.net_weight_method::text, '') <> 'ENTRADA_TARA' and w.exit_weight is not null then 'exit'
        when w.entry_weight is not null then 'entry'
        else null
      end as stage
    from weighings w
    where w.organization_id = '${ORG}' and w.ticket_number is not null
    order by w.ticket_number desc
  `).find((row) => row[1]);
  const biogerTicket = biogerTrip
    ? await fetchBinary(bioger, 'GET', `weighings/trips/${biogerTrip[0]}/ticket?stage=${biogerTrip[1]}`)
    : null;
  check(
    '25. El tiquete real de BIOGER incluye su logo',
    !!biogerTicket && biogerTicket.ok && biogerTicket.buffer.subarray(0, 5).toString('latin1') === '%PDF-' && biogerTicket.buffer.toString('latin1').includes('/Subtype /Image'),
    biogerTicket ? `${biogerTicket.status} ${biogerTicket.buffer.length} bytes` : 'Sin pesaje BIOGER',
  );
} catch (error) {
  check('Sin errores inesperados', false, String(error));
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
