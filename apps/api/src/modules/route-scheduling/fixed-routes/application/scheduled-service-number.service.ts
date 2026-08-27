import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

const PREFIX = 'SRV';
const PAD_LENGTH = 6;

@Injectable()
export class ScheduledServiceNumberService {
  async next(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ): Promise<string> {
    const counter = await tx.scheduledServiceCounter.upsert({
      where: { organizationId },
      create: { organizationId, lastValue: 1 },
      update: { lastValue: { increment: 1 } },
    });
    return `${PREFIX}-${String(counter.lastValue).padStart(PAD_LENGTH, '0')}`;
  }
}
