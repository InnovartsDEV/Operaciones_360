// Comprobación de D6.1 · limpieza de tarifas, contra la base y la API real (puerto 3001).
// Las tablas viejas vacías se borraron y las tarifas de residuo y de vehículo siguen respondiendo igual.
import { login, call, sql, ORG, ADMIN , TARIFA_RESIDUO, TARIFA_VEHICULO } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

// Desde D6.2a existe la tabla única tariffs (con basis) y desde D6.3 la nueva client_tariffs (con
// organization_id): lo que no debe quedar son las versiones viejas.
const [[gone]] = sql(`select (to_regclass('tarifa_migracion_pendiente') is null
    and (to_regclass('tariffs') is null or exists (select 1 from information_schema.columns where table_name = 'tariffs' and column_name = 'basis'))
    and (to_regclass('client_tariffs') is null or exists (select 1 from information_schema.columns where table_name = 'client_tariffs' and column_name = 'organization_id')))::text`);
check('Las tablas viejas tariffs, client_tariffs y tarifa_migracion_pendiente ya no existen', gone === 'true', gone);

// La tariff_id vieja (siempre vacía) se borró en D6.1; desde D6.2b tariff_id es la tarifa de residuo de la
// línea y apunta a la tabla única.
const [[column]] = sql(`select (not exists (select 1 from information_schema.columns where table_name = 'order_lines' and column_name = 'tariff_id')
  or exists (select 1 from pg_constraint where conname = 'order_lines_tariff_id_fkey' and confrelid = 'tariffs'::regclass
    and exists (select 1 from information_schema.columns where table_name = 'tariffs' and column_name = 'basis')))::text`);
check('order_lines no conserva la tariff_id vieja', column === 'true', column);

const [[waste, vehicle]] = sql(`select (select count(*) from ${TARIFA_RESIDUO} x where deleted_at is null and organization_id = '${ORG}'),
  (select count(*) from ${TARIFA_VEHICULO} x where deleted_at is null and organization_id = '${ORG}')`);
const wasteApi = await call(bioger, 'GET', 'tarifas-residuo');
const vehicleApi = await call(bioger, 'GET', 'tarifas-vehiculo');
const size = (r) => (Array.isArray(r.data) ? r.data.length : (r.data?.items?.length ?? r.data?.total ?? -1));
check('Las tarifas de residuo siguen respondiendo', wasteApi.ok && size(wasteApi) > 0, `${wasteApi.status} ${size(wasteApi)} en la API, ${waste} en la base`);
check('Las tarifas de vehículo siguen respondiendo', vehicleApi.ok && size(vehicleApi) > 0, `${vehicleApi.status} ${size(vehicleApi)} en la API, ${vehicle} en la base`);

const [[usedWaste]] = sql(`select t.waste_type_id from ${TARIFA_RESIDUO} t where t.deleted_at is null and t.organization_id = '${ORG}' limit 1`);
const removal = await call(bioger, 'DELETE', `waste-types/${usedWaste}`);
check('Un tipo de residuo con tarifa no se deja borrar (el conteo de referencias sigue)', !removal.ok, String(removal.status));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
