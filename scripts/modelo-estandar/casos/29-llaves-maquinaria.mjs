import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const sqlFails = (query) => {
  try {
    sql(query);
    return false;
  } catch {
    return true;
  }
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const stamp = String(Date.now()).slice(-7);
const nobody = '00000000-0000-7000-8000-000000000000';

const [[keys]] = sql(`select count(*) from pg_constraint where conname in ('vehicles_client_id_fkey', 'drivers_client_id_fkey', 'route_templates_client_id_fkey',
  'receiving_windows_client_id_fkey', 'client_portal_notifications_client_id_fkey', 'trip_stops_completed_by_driver_id_fkey', 'order_client_delivery_vehicles_vehicle_id_fkey') and convalidated`);
check('Las 7 llaves nuevas existen y están validadas', keys === '7', keys);
const [[bare]] = sql(`select count(*) from pg_constraint k where k.contype = 'f' and k.connamespace = 'public'::regnamespace
  and not exists (select 1 from pg_index i where i.indrelid = k.conrelid and i.indkey[0] = k.conkey[1])`);
check('Toda llave foránea tiene índice', bare === '0', bare);
check('Un vehículo no puede apuntar a un cliente inexistente', sqlFails(`update vehicles set client_id = '${nobody}' where id = (select id from vehicles limit 1)`));

const [[axle, axleType]] = sql(`select id, vehicle_type_id from axle_configurations where organization_id = '${ORG}' and deleted_at is null limit 1`);
const base = { axleConfigurationId: axle, vehicleTypeId: axleType, tareWeight: 9000, requiresExitWeighing: false };
const machine = await call(bioger, 'POST', 'vehicles', { ...base, kind: 'MACHINERY', internalCode: ` ma-${stamp} ` });
check('BIOGER registra maquinaria sin placa y el código queda normalizado', machine.ok && machine.data.internalCode === `MA-${stamp}` && machine.data.kind === 'MACHINERY', JSON.stringify(machine.data?.internalCode ?? machine.body));
const repeated = await call(bioger, 'POST', 'vehicles', { ...base, kind: 'MACHINERY', internalCode: `MA-${stamp}` });
check('El código repetido responde 409', repeated.status === 409, String(repeated.status));
const noCode = await call(bioger, 'POST', 'vehicles', { ...base, kind: 'MACHINERY' });
check('Maquinaria sin código responde 400', noCode.status === 400, String(noCode.status));
const symbols = await call(bioger, 'POST', 'vehicles', { ...base, kind: 'MACHINERY', internalCode: 'MA#1' });
check('Un código con símbolos responde 400', symbols.status === 400, String(symbols.status));
const noPlate = await call(bioger, 'POST', 'vehicles', { ...base, internalCode: `VX-${stamp}` });
check('Un vehículo sin placa responde 400', noPlate.status === 400, String(noPlate.status));
check('La base rechaza un vehículo sin placa', sqlFails(`insert into vehicles (organization_id, internal_code, updated_at) values ('${ORG}', 'VX-${stamp}', now())`));
if (machine.ok) {
  const plate = `MQ${stamp.slice(-4)}`;
  const turned = await call(bioger, 'PATCH', `vehicles/${machine.data.id}`, { kind: 'VEHICLE', plate });
  check('Pasar de maquinaria a vehículo pide placa y quita el código', turned.ok && turned.data.plate === plate && turned.data.internalCode === null, String(turned.status));
  await call(bioger, 'DELETE', `vehicles/${machine.data.id}`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
