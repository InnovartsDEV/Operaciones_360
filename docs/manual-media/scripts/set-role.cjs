const path = require('node:path');
const api = path.resolve(__dirname, '../../../apps/api');
const req = require('node:module').createRequire(path.join(api, 'package.json'));
req('dotenv').config({ path: path.join(api, '.env'), quiet: true });
const { PrismaClient } = req('@prisma/client');
const { PrismaPg } = req('@prisma/adapter-pg');
const { Pool } = req('pg');

const [email, role] = process.argv.slice(2);
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
(async () => {
  const user = await prisma.user.findFirst({ where: { email } });
  if (!user) throw new Error(`No existe ${email}`);
  await prisma.user.update({ where: { id: user.id }, data: { role } });
  process.stdout.write(JSON.stringify({ previous: user.role ?? null }));
  await prisma.$disconnect();
  await pool.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
