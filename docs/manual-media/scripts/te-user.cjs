const path = require('node:path');
const fs = require('node:fs');
const teApi = path.resolve(__dirname, '../../../../Template-engine/api');
const req = require('node:module').createRequire(path.join(teApi, 'package.json'));
req('dotenv').config({ path: path.join(teApi, '.env'), quiet: true });
const { PrismaClient } = req('@prisma/client');
const { PrismaPg } = req('@prisma/adapter-pg');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const accounts = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'demo-accounts.json'), 'utf8'));

(async () => {
  const entidad = await prisma.entidad.findFirst({ where: { nombre: { contains: 'BIOGER' } } });
  if (!entidad) throw new Error('No existe la entidad BIOGER en plantillas.');
  for (const key of ['comercial', 'admin']) {
    const acc = accounts[key];
    let u = await prisma.usuario.findFirst({ where: { email: acc.email } });
    if (!u) u = await prisma.usuario.create({ data: { nombre: acc.name, username: acc.username, email: acc.email, estado: true } });
    await prisma.usuarioRol.deleteMany({ where: { usuario_id: u.id } });
    await prisma.usuarioEntidad.deleteMany({ where: { usuario_id: u.id, entidad_id: { not: entidad.id } } });
    const link = await prisma.usuarioEntidad.findFirst({ where: { usuario_id: u.id, entidad_id: entidad.id } });
    if (!link) await prisma.usuarioEntidad.create({ data: { usuario_id: u.id, entidad_id: entidad.id, estado: true } });
    console.log('usuario plantillas listo', acc.email);
  }
  await prisma.$disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
