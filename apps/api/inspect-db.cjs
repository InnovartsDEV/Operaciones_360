const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const p = new PrismaClient({ adapter });

(async () => {
  const inv = await p.invitation.findMany({
    orderBy: { createdAt: 'desc' },
    take: 5,
  });
  console.log('INVITATIONS', JSON.stringify(inv, null, 2));

  const members = await p.member.findMany({
    take: 20,
    include: {
      user: { select: { email: true, emailVerified: true, name: true } },
    },
  });
  console.log(
    'MEMBERS',
    JSON.stringify(
      members.map((m) => ({
        id: m.id,
        orgId: m.organizationId,
        role: m.role,
        email: m.user.email,
        verified: m.user.emailVerified,
        name: m.user.name,
      })),
      null,
      2,
    ),
  );

  const users = await p.user.findMany({
    take: 20,
    select: { id: true, email: true, emailVerified: true, name: true },
    orderBy: { createdAt: 'desc' },
  });
  console.log('USERS', JSON.stringify(users, null, 2));

  await p.$disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
