import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

const SINGLETON_ID = 'singleton';
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const MAX_ERROR_LENGTH = 500;

export type SiesaSyncHealth = {
  isHealthy: boolean;
  lastSyncSuccessAt: Date | null;
  lastSyncError: string | null;
};

@Injectable()
export class SiesaSyncHealthService {
  constructor(private readonly prisma: PrismaService) {}

  async recordSuccess(): Promise<void> {
    const now = new Date();
    await this.prisma.systemSettings.upsert({
      where: { id: SINGLETON_ID },
      update: {
        siesaLastSyncSuccessAt: now,
        siesaLastSyncErrorAt: null,
        siesaLastSyncError: null,
      },
      create: { siesaLastSyncSuccessAt: now },
    });
  }

  async recordFailure(message: string): Promise<void> {
    const now = new Date();
    const truncated = message.slice(0, MAX_ERROR_LENGTH);
    await this.prisma.systemSettings.upsert({
      where: { id: SINGLETON_ID },
      update: {
        siesaLastSyncErrorAt: now,
        siesaLastSyncError: truncated,
      },
      create: {
        siesaLastSyncErrorAt: now,
        siesaLastSyncError: truncated,
      },
    });
  }

  async getHealth(): Promise<SiesaSyncHealth> {
    const settings = await this.prisma.systemSettings.findUnique({
      where: { id: SINGLETON_ID },
    });
    const lastSyncSuccessAt = settings?.siesaLastSyncSuccessAt ?? null;
    const lastSyncError = settings?.siesaLastSyncError ?? null;
    const isStale =
      !lastSyncSuccessAt ||
      Date.now() - lastSyncSuccessAt.getTime() > STALE_AFTER_MS;
    return {
      isHealthy: !isStale && !lastSyncError,
      lastSyncSuccessAt,
      lastSyncError,
    };
  }
}
