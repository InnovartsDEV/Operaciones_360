import type { PrismaService } from '../modules/prisma/prisma.service';

export async function isExclusiveAccount(
  prisma: PrismaService,
  userId: string,
  organizationId: string,
): Promise<boolean> {
  const [user, foreignMembers, portalAccounts, foreignDrivers] =
    await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
      prisma.member.count({
        where: { userId, organizationId: { not: organizationId } },
      }),
      prisma.clientPortalAccount.count({ where: { userId } }),
      prisma.drivers.count({
        where: {
          userId,
          deletedAt: null,
          organizationId: { not: organizationId },
        },
      }),
    ]);

  if (!user) return false;
  if ((user.role ?? '').split(',').includes('superadmin')) return false;
  return foreignMembers === 0 && portalAccounts === 0 && foreignDrivers === 0;
}
