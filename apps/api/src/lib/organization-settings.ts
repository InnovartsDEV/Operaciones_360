import type { PrismaClient } from '@prisma/client';
import {
  parseOrganizationSettings,
  type OrganizationSettingSection,
  type OrganizationSettingsBySection,
} from '@repo/shared';

type SettingsClient = Pick<PrismaClient, 'organizationSetting'>;

const TTL_MS = 30_000;
const cache = new Map<string, { value: unknown; expiresAt: number }>();

function cacheKey(
  organizationId: string,
  section: OrganizationSettingSection,
): string {
  return `${organizationId}:${section}`;
}

export async function getOrganizationSettings<
  K extends OrganizationSettingSection,
>(
  prisma: SettingsClient,
  organizationId: string,
  section: K,
): Promise<OrganizationSettingsBySection[K]> {
  const key = cacheKey(organizationId, section);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value as OrganizationSettingsBySection[K];
  }

  const row = await prisma.organizationSetting.findUnique({
    where: {
      organizationId_section: { organizationId, section },
    },
    select: { config: true },
  });
  const value = parseOrganizationSettings(section, row?.config ?? null);
  cache.set(key, { value, expiresAt: Date.now() + TTL_MS });
  return value;
}

export function invalidateOrganizationSettings(
  organizationId: string,
  section?: OrganizationSettingSection,
): void {
  if (section) {
    cache.delete(cacheKey(organizationId, section));
    return;
  }
  const prefix = `${organizationId}:`;
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}
