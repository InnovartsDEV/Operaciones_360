import type { PrismaClient } from '@prisma/client';
import {
  DEFAULT_NEW_ORGANIZATION_MODULES,
  type OrganizationModuleCode,
} from '@repo/shared';

type ModulesClient = Pick<PrismaClient, 'organizationModule'>;

const TTL_MS = 30_000;
const cache = new Map<
  string,
  { value: ReadonlySet<OrganizationModuleCode>; expiresAt: number }
>();

export async function getEnabledModules(
  prisma: ModulesClient,
  organizationId: string,
): Promise<ReadonlySet<OrganizationModuleCode>> {
  const cached = cache.get(organizationId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const rows = await prisma.organizationModule.findMany({
    where: { organizationId, enabled: true },
    select: { module: true },
  });
  const value = new Set(rows.map((row) => row.module));
  cache.set(organizationId, { value, expiresAt: Date.now() + TTL_MS });
  return value;
}

export async function isModuleEnabled(
  prisma: ModulesClient,
  organizationId: string,
  module: OrganizationModuleCode,
): Promise<boolean> {
  return (await getEnabledModules(prisma, organizationId)).has(module);
}

export function invalidateOrganizationModules(organizationId: string): void {
  cache.delete(organizationId);
}

export async function ensureDefaultModules(
  prisma: ModulesClient,
  organizationId: string,
): Promise<void> {
  await prisma.organizationModule.createMany({
    data: DEFAULT_NEW_ORGANIZATION_MODULES.map((module) => ({
      organizationId,
      module,
    })),
    skipDuplicates: true,
  });
  invalidateOrganizationModules(organizationId);
}
