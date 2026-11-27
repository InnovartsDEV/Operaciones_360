import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { nextSequence } from '../../../../common/sequence/next-sequence';

const PREFIX = 'SRV';
const PAD_LENGTH = 6;

@Injectable()
export class ScheduledServiceNumberService {
  async next(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ): Promise<string> {
    const value = await nextSequence(tx, organizationId, 'SERVICE_NUMBER');
    return `${PREFIX}-${String(value).padStart(PAD_LENGTH, '0')}`;
  }
}
