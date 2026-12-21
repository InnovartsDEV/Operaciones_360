import type { PrismaClient } from '@prisma/client';
import {
  DEFAULT_SEQUENCES_SETTINGS,
  formatSequenceCode,
  type SequenceFormat,
} from '@repo/shared';
import { getOrganizationSettings } from './organization-settings';

type SettingsClient = Pick<PrismaClient, 'organizationSetting'>;

export async function getWeighingTicketFormat(
  prisma: SettingsClient | null | undefined,
  organizationId: string,
): Promise<SequenceFormat> {
  if (!prisma) return { ...DEFAULT_SEQUENCES_SETTINGS.weighingTicket };
  try {
    const settings = await getOrganizationSettings(
      prisma,
      organizationId,
      'SEQUENCES',
    );
    return settings.weighingTicket;
  } catch {
    return { ...DEFAULT_SEQUENCES_SETTINGS.weighingTicket };
  }
}

export async function formatTicketNumberForOrganization(
  prisma: SettingsClient | null | undefined,
  organizationId: string,
  value: number,
): Promise<string> {
  const format = await getWeighingTicketFormat(prisma, organizationId);
  return formatSequenceCode(format, value);
}
