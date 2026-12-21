import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const sqlFails = (query, expected) => {
  try {
    sql(query);
    return false;
  } catch (error) {
    return String(error.stderr ?? error.message).includes(expected);
  }
};

const [[oldColumns]] = sql(`select count(*) from information_schema.columns where table_name = 'orders'
  and (column_name like 'quote%' or column_name like 'contract%' or column_name like 'legal_representative%' or column_name = 'quoted_value')`);
check('orders ya no tiene columnas de cotización ni contrato', oldColumns === '0', oldColumns);

const [[orphans, jsonLeft]] = sql(`select
  (select count(*) from order_contract_vehicles v where not exists (select 1 from order_contracts c where c.order_id = v.order_id)),
  (select count(*) from information_schema.columns where data_type = 'jsonb' and table_name like 'order%' and table_name <> 'order_status_changes')`);
check('Los vehículos del contrato son filas y no JSON', orphans === '0' && jsonLeft === '0', `${orphans} huérfanos, ${jsonLeft} columnas JSON`);

const [[quoted]] = sql(`select q.order_id from order_quotes q join orders o on o.id = q.order_id join order_contracts c on c.order_id = o.id
  where o.organization_id = '${ORG}' and o.deleted_at is null and q.value is not null and c.start_date is not null order by o.created_at limit 1`);
check('La base rechaza dos vehículos del contrato en la misma posición', sqlFails(`insert into order_contract_vehicles (order_id, position, plate, nombres, apellidos, identificacion) values ('${quoted}', 1, 'AAA111', 'N', 'A', '1'), ('${quoted}', 1, 'BBB222', 'N', 'B', '2')`, 'order_contract_vehicles_order_id_position_key'));

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const [[value, start, months, legal]] = sql(`select q.value, c.start_date, coalesce(c.duration_months::text, ''), coalesce(c.legal_representative, '')
  from order_quotes q join order_contracts c on c.order_id = q.order_id where q.order_id = '${quoted}'`);
const detail = await call(bioger, 'GET', `orders/${quoted}`);
check(
  'La API responde cotización y contrato desde las tablas nuevas',
  detail.ok && Number(detail.data.quotedValue) === Number(value) && String(detail.data.contractStartDate).startsWith(start)
    && String(detail.data.contractDurationMonths ?? '') === months && (detail.data.legalRepresentative ?? '') === legal
    && !('quote' in detail.data) && !('contract' in detail.data),
  `${detail.status} ${detail.data?.quotedValue} ${detail.data?.contractStartDate}`,
);

const [[withVehicles, vehicleCount]] = sql(`select order_id, count(*) from order_contract_vehicles group by 1 order by 1 limit 1`);
if (withVehicles) {
  const [[org]] = sql(`select organization_id from orders where id = '${withVehicles}'`);
  const session = org === ORG ? bioger : await login(ADMIN.email, ADMIN.password, org);
  const vehicles = await call(session, 'GET', `orders/${withVehicles}`);
  check('Los vehículos del contrato salen en orden y completos', vehicles.ok && vehicles.data.contractVehicles?.length === Number(vehicleCount) && vehicles.data.contractVehicles.every((v) => v.plate && v.nombres && v.apellidos && v.identificacion), JSON.stringify(vehicles.data?.contractVehicles));
}

const [[noContract]] = sql(`select o.id from orders o where o.organization_id = '${ORG}' and o.deleted_at is null and not exists (select 1 from order_contracts c where c.order_id = o.id) limit 1`);
if (noContract) {
  const empty = await call(bioger, 'GET', `orders/${noContract}`);
  check('Una solicitud sin contrato responde vacío', empty.ok && empty.data.contractStartDate === null && empty.data.contractVehicles === null && empty.data.legalRepresentative === null, String(empty.status));
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
