import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

const FOLIO_PREFIX = 'RCH';
const FOLIO_PAD_LENGTH = 5;

@Injectable()
export class FolioService {
  constructor(private readonly prisma: PrismaService) {}

  async next(organizationId: string): Promise<string> {
    const counter = await this.prisma.folioCounter.upsert({
      where: { organizationId },
      create: { organizationId, lastValue: 1 },
      update: { lastValue: { increment: 1 } },
    });
    return `${FOLIO_PREFIX}-${String(counter.lastValue).padStart(FOLIO_PAD_LENGTH, '0')}`;
  }
}
