import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { nextSequence } from '../../../../common/sequence/next-sequence';

const FOLIO_PREFIX = 'PAB';
const FOLIO_PAD_LENGTH = 5;

@Injectable()
export class FolioService {
  async next(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ): Promise<string> {
    const value = await nextSequence(tx, organizationId, 'ORDER_FOLIO');
    return `${FOLIO_PREFIX}-${String(value).padStart(FOLIO_PAD_LENGTH, '0')}`;
  }
}
