// Comprobación de D6.1 · limpieza de tarifas, contra la base y la API real (puerto 3001).
// Las tablas viejas vacías se borraron y las tarifas de residuo y de vehículo siguen respondiendo igual.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[gone]] = sql(`select count(*) from unnest(array['tariffs', 'client_tariffs', 'tarifa_migracion_pendiente']) t where to_regclass(t) is not null`);
check('tariffs, client_tariffs y tarifa_migracion_pendiente ya no existen', gone === '0', gone);

const [[column]] = sql(`select count(*) from information_schema.columns where table_name = 'order_lines' and column_name = 'tariff_id'`);
check('order_lines ya no tiene tariff_id', column === '0', column);

const [[waste, vehicle]] = sql(`select (select count(*) from tarifa_residuo where deleted_at is null and organization_id = '${ORG}'),
  (select count(*) from tarifa_vehiculo where deleted_at is null and organization_id = '${ORG}')`);
const wasteApi = await call(bioger, 'GET', 'tarifas-residuo');
const vehicleApi = await call(bioger, 'GET', 'tarifas-vehiculo');
const size = (r) => (Array.isArray(r.data) ? r.data.length : (r.data?.items?.length ?? r.data?.total ?? -1));
check('Las tarifas de residuo siguen respondiendo', wasteApi.ok && size(wasteApi) > 0, `${wasteApi.status} ${size(wasteApi)} en la API, ${waste} en la base`);
check('Las tarifas de vehículo siguen respondiendo', vehicleApi.ok && size(vehicleApi) > 0, `${vehicleApi.status} ${size(vehicleApi)} en la API, ${vehicle} en la base`);

const [[usedWaste]] = sql(`select t.waste_type_id from tarifa_residuo t where t.deleted_at is null and t.organization_id = '${ORG}' limit 1`);
const removal = await call(bioger, 'DELETE', `waste-types/${usedWaste}`);
check('Un tipo de residuo con tarifa no se deja borrar (el conteo de referencias sigue)', !removal.ok, String(removal.status));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
