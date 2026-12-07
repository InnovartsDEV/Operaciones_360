import type { PrismaService } from '../../modules/platform/prisma/prisma.service';

export const ORGANIZATION_NAME_FALLBACK = 'la empresa';

export async function organizationName(
  prisma: Pick<PrismaService, 'organization'>,
  organizationId: string,
): Promise<string> {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { name: true },
  });
  return organization?.name?.trim() || ORGANIZATION_NAME_FALLBACK;
}
