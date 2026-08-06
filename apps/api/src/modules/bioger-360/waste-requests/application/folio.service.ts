import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

const FOLIO_PREFIX = 'RCH';
const FOLIO_PAD_LENGTH = 5;

@Injectable()
export class FolioService {
  async next(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ): Promise<string> {
    const counter = await tx.folioCounter.upsert({
      where: { organizationId },
      create: { organizationId, lastValue: 1 },
      update: { lastValue: { increment: 1 } },
    });
    return `${FOLIO_PREFIX}-${String(counter.lastValue).padStart(FOLIO_PAD_LENGTH, '0')}`;
  }
}
