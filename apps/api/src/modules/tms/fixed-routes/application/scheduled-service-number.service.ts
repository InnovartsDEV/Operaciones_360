import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { formatSequenceCode, sequenceScopeKey } from '@repo/shared';
import { nextSequence } from '../../../../common/sequence/next-sequence';
import { getOrganizationSettings } from '../../../../lib/organization-settings';

@Injectable()
export class ScheduledServiceNumberService {
  async next(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ): Promise<string> {
    const { serviceNumber: format } = await getOrganizationSettings(
      tx,
      organizationId,
      'SEQUENCES',
    );
    const now = new Date();
    const value = await nextSequence(tx, organizationId, 'SERVICE_NUMBER', 1, {
      scopeKey: sequenceScopeKey(format, now),
      startAt: format.startAt,
    });
    return formatSequenceCode(format, value, now);
  }
}
