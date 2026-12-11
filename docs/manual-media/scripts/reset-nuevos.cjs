const path = require('node:path');
const api = path.resolve(__dirname, '../../../apps/api');
const req = require('node:module').createRequire(path.join(api, 'package.json'));
req('dotenv').config({ path: path.join(api, '.env'), quiet: true });
const { PrismaClient } = req('@prisma/client');
const { PrismaPg } = req('@prisma/adapter-pg');
const { Pool } = req('pg');

const NUEVOS = [
  { documentNumber: '900111222', email: 'registro.andinos@example.com' },
  { documentNumber: '900333444', email: 'compras.pacifico@example.com' },
];

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

(async () => {
  for (const { documentNumber, email } of NUEVOS) {
    const clients = await prisma.client.findMany({ where: { OR: [{ documentNumber }, { email }] }, select: { id: true } });
    const users = await prisma.user.findMany({ where: { email }, select: { id: true } });
    const clientIds = clients.map((c) => c.id);
    const userIds = users.map((u) => u.id);
    await prisma.clientPortalAccount.deleteMany({ where: { OR: [{ clientId: { in: clientIds } }, { userId: { in: userIds } }] } });
    await prisma.client.deleteMany({ where: { id: { in: clientIds } } });
    await prisma.generador.deleteMany({ where: { documentNumber, clientes: { none: {} } } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.verification.deleteMany({ where: { identifier: { contains: email } } }).catch(() => {});
    console.log(`${documentNumber}: ${clientIds.length} cliente(s), ${userIds.length} usuario(s) borrados`);
  }
  await prisma.$disconnect();
  await pool.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
