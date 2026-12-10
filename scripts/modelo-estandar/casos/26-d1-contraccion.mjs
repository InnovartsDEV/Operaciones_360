import { login, call, sql, ORG, ADMIN, day } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const OLD_TABLES = ['folio_counters', 'scheduled_service_counters', 'disposal_trip_ticket_counters', 'delivery_proposal_counters', 'scheduled_service_discharge_counters'];
const [[tablesLeft]] = sql(`select count(*) from information_schema.tables where table_schema = 'public' and table_name in (${OLD_TABLES.map((t) => `'${t}'`).join(', ')})`);
check('Las 5 tablas de contadores viejas ya no existen', tablesLeft === '0', `${tablesLeft} presentes`);

const OLD_COLUMNS = ['siesa_last_sync_success_at', 'siesa_last_sync_error_at', 'siesa_last_sync_error'];
const [[columnsLeft]] = sql(`select count(*) from information_schema.columns where table_name = 'system_settings' and column_name in (${OLD_COLUMNS.map((c) => `'${c}'`).join(', ')})`);
check('system_settings ya no tiene las 3 columnas siesa_last_sync_*', columnsLeft === '0', `${columnsLeft} presentes`);

const GONE = ['siesaLastSyncSuccessAt', 'siesaLastSyncErrorAt', 'siesaLastSyncError'];
const SECURITY = ['maxLoginAttempts', 'lockoutWindowMinutes', 'sessionExpirationMinutes', 'passwordMinLength'];
const noOldFields = (data) => GONE.every((k) => !(k in (data ?? {})));
const hasSecurity = (data) => SECURITY.every((k) => typeof data?.[k] === 'number');

const settings = await call(bioger, 'GET', 'admin/system-settings');
check('GET system-settings responde 200 sin los 3 campos y con los de seguridad', settings.status === 200 && noOldFields(settings.data) && hasSecurity(settings.data), `${settings.status}`);

const patched = await call(bioger, 'PATCH', 'admin/system-settings', { maxLoginAttempts: settings.data?.maxLoginAttempts });
check('PATCH system-settings responde 200 sin los 3 campos', patched.status === 200 && noOldFields(patched.data) && hasSecurity(patched.data), `${patched.status}`);

const [[scopes]] = sql(`select count(distinct scope) from sequence_counters where organization_id = '${ORG}' and scope_key = ''
  and scope in ('ORDER_FOLIO', 'SERVICE_NUMBER', 'WEIGHING_TICKET', 'PROPOSAL_FOLIO', 'DISCHARGE')`);
check('Los 5 consecutivos de la organización existen en sequence_counters', scopes === '5', `${scopes} de 5`);

const [[sourceId]] = sql(`
  select o.id from orders o join clients c on c.id = o.client_id
  where o.organization_id = '${ORG}' and o.deleted_at is null and o.requires_transport and c.siesa_verified
  order by o.folio limit 1`);
const source = (await call(bioger, 'GET', `orders/${sourceId}`)).data;
const body = {
  clientId: source.clientId,
  requesterDocumentTypeId: source.requesterDocumentTypeId,
  requesterDocumentNumber: source.requesterDocumentNumber,
  requesterRut: source.requesterRut,
  requesterName: source.requesterName,
  requesterEmail: source.requesterEmail,
  requesterPhone: source.requesterPhone,
  legalRepresentative: source.legalRepresentative ?? 'Representante D1',
  legalRepresentativeDocument: source.legalRepresentativeDocument ?? '1000000',
  legalRepresentativeDocumentPlace: source.legalRepresentativeDocumentPlace ?? 'Cali',
  isPublicUtility: source.isPublicUtility ?? false,
  contractType: source.contractType ?? 'PRIVATE',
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
  tarifaVehiculoId: source.tarifaVehiculoId,
  pickupAddress: source.pickupAddress,
  pickupDepartment: source.pickupDepartment,
  pickupCity: source.pickupCity,
  pickupStartDate: day(30),
  pickupWeekdays: source.pickupWeekdays ?? [],
  observations: 'Solicitud de prueba D1 contracción',
  dataProcessingAccepted: true,
  paymentTerms: 'CONTADO',
  creditStudyAuthorized: true,
};
const [[before]] = sql(`select last_value from sequence_counters where organization_id = '${ORG}' and scope = 'ORDER_FOLIO' and scope_key = ''`);
const created = await call(bioger, 'POST', 'orders', body);
check('BIOGER crea una solicitud', created.ok, created.ok ? created.data.status : JSON.stringify(created.body).slice(0, 300));
if (created.ok) {
  const [[folio]] = sql(`select folio from orders where id = '${created.data.id}'`);
  const [[after]] = sql(`select last_value from sequence_counters where organization_id = '${ORG}' and scope = 'ORDER_FOLIO' and scope_key = ''`);
  check('El folio nuevo continúa el consecutivo de sequence_counters', Number(folio.replace(/\D/g, '')) === Number(before) + 1 && Number(after) === Number(before) + 1, `antes ${before}, folio ${folio}, después ${after}`);
  await call(bioger, 'DELETE', `orders/${created.data.id}`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
