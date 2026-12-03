import { createRequire } from 'node:module';
import { join } from 'node:path';
import { login, call, sql, ORG, ADMIN, ROOT } from './lib.mjs';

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
  and column_name in ('delivery_vehicle_ids', 'delivery_principal_vehicle_id', 'delivery_date')`);
check('orders ya no tiene columnas de entrega del cliente', oldColumns === '0', oldColumns);

const [[deliveries, vehicles, principals]] = sql(`select (select count(*) from order_client_deliveries),
  (select count(*) from order_client_delivery_vehicles), (select count(*) from order_client_delivery_vehicles where is_principal)`);
check('Las entregas del cliente quedaron en sus tablas', Number(deliveries) > 0 && Number(vehicles) > 0 && Number(principals) > 0, `${deliveries} fechas, ${vehicles} vehículos, ${principals} principales`);

const [[orderId, vehicleId, deliveryDate]] = sql(`select v.order_id, v.vehicle_id, d.delivery_date
  from order_client_delivery_vehicles v join order_client_deliveries d on d.order_id = v.order_id join orders o on o.id = v.order_id
  where v.is_principal and o.organization_id = '${ORG}' and o.deleted_at is null order by o.created_at limit 1`);
const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const detail = await call(bioger, 'GET', `waste-requests/${orderId}`);
const shown = detail.data?.deliveryVehicles ?? [];
check(
  'La API responde vehículos, principal y fecha desde las tablas nuevas',
  detail.ok &&
    detail.data.deliveryVehicleIds.includes(vehicleId) &&
    detail.data.deliveryPrincipalVehicleId === vehicleId &&
    String(detail.data.deliveryDate).startsWith(deliveryDate) &&
    shown.some((v) => v.id === vehicleId && v.isPrincipal) &&
    !('clientDelivery' in detail.data) &&
    !('clientDeliveryVehicles' in detail.data),
  `${detail.status} ${JSON.stringify(detail.data?.deliveryVehicleIds)} ${detail.data?.deliveryPrincipalVehicleId} ${detail.data?.deliveryDate}`,
);

const [[otherVehicle]] = sql(`select id from vehicles where id <> '${vehicleId}' and deleted_at is null limit 1`);
check('No puede haber dos vehículos principales', sqlFails(`insert into order_client_delivery_vehicles (order_id, vehicle_id, position, is_principal, updated_at)
  values ('${orderId}', '${otherVehicle}', 99, true, now())`, 'order_client_delivery_vehicles_principal_key'));
check('Un vehículo fuera de la lista tiene que ser el principal', sqlFails(`insert into order_client_delivery_vehicles (order_id, vehicle_id, position, is_principal, updated_at)
  values ('${orderId}', '${otherVehicle}', null, false, now())`, 'listed_or_principal_check'));
check('El vehículo tiene que existir', sqlFails(`insert into order_client_delivery_vehicles (order_id, vehicle_id, position, updated_at)
  values ('${orderId}', '00000000-0000-7000-8000-000000000000', 98, now())`, 'order_client_delivery_vehicles_vehicle_id_fkey'));

const require = createRequire(join(ROOT, 'apps', 'api', 'package.json'));
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const { writeOrderClientDelivery } = require(join(ROOT, 'apps', 'api', 'dist', 'src', 'lib', 'order-client-delivery.js'));
const pool = new Pool({ connectionString: `postgresql://estandar:estandar@localhost:5433/${process.env.CASOS_DB ?? 'estandar'}` });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
const write = (changes) =>
  prisma.$transaction(async (tx) => tx.order.update({ where: { id: orderId }, data: await writeOrderClientDelivery(tx, orderId, changes), select: { id: true } }));
const read = async () => (await call(bioger, 'GET', `waste-requests/${orderId}`)).data;
const original = { ids: detail.data.deliveryVehicleIds, principal: detail.data.deliveryPrincipalVehicleId, date: detail.data.deliveryDate };

try {
  await write({ principalVehicleId: otherVehicle });
  let now = await read();
  check('Cambiar el principal a un vehículo fuera de la lista no altera la lista', now.deliveryPrincipalVehicleId === otherVehicle && JSON.stringify(now.deliveryVehicleIds) === JSON.stringify(original.ids), `${now.deliveryPrincipalVehicleId} ${JSON.stringify(now.deliveryVehicleIds)}`);

  await write({ principalVehicleId: vehicleId });
  now = await read();
  const [[leftovers]] = sql(`select count(*) from order_client_delivery_vehicles where order_id = '${orderId}' and position is null`);
  check('Volver al principal de la lista borra la fila suelta', now.deliveryPrincipalVehicleId === vehicleId && leftovers === '0', `${now.deliveryPrincipalVehicleId} ${leftovers}`);

  await write({ deliveryDate: new Date('2027-01-15T00:00:00.000Z') });
  now = await read();
  check('La fecha de entrega se actualiza', String(now.deliveryDate).startsWith('2027-01-15'), String(now.deliveryDate));

  await write({ delivery: null });
  now = await read();
  const [[rowsLeft]] = sql(`select (select count(*) from order_client_deliveries where order_id = '${orderId}') + (select count(*) from order_client_delivery_vehicles where order_id = '${orderId}')`);
  check('Quitar la entrega no deja filas vacías', now.deliveryVehicleIds.length === 0 && now.deliveryPrincipalVehicleId === null && now.deliveryDate === null && rowsLeft === '0', `${JSON.stringify(now.deliveryVehicleIds)} ${rowsLeft}`);

  await write({ delivery: { vehicleIds: original.ids, principalVehicleId: original.principal, deliveryDate: new Date(`${String(original.date).slice(0, 10)}T00:00:00.000Z`) } });
  now = await read();
  check('Reemplazar la entrega la deja como estaba', JSON.stringify(now.deliveryVehicleIds) === JSON.stringify(original.ids) && now.deliveryPrincipalVehicleId === original.principal && String(now.deliveryDate) === String(original.date), `${JSON.stringify(now.deliveryVehicleIds)} ${now.deliveryPrincipalVehicleId} ${now.deliveryDate}`);
} finally {
  await prisma.$disconnect();
  await pool.end();
}

const [[none] = []] = sql(`select o.id from orders o where o.organization_id = '${ORG}' and o.deleted_at is null
  and not exists (select 1 from order_client_delivery_vehicles v where v.order_id = o.id) and not exists (select 1 from order_client_deliveries d where d.order_id = o.id) limit 1`);
if (none) {
  const empty = await call(bioger, 'GET', `waste-requests/${none}`);
  check('Una solicitud sin entrega del cliente responde vacío', empty.ok && empty.data.deliveryVehicleIds.length === 0 && empty.data.deliveryPrincipalVehicleId === null && empty.data.deliveryDate === null, String(empty.status));
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
