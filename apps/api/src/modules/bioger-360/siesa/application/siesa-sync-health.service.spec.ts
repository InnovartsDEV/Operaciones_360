import { SiesaSyncHealthService } from './siesa-sync-health.service';
import type { PrismaService } from '../../../prisma/prisma.service';

type SystemSettingsMocks = {
  upsert?: jest.Mock<Promise<unknown>, [unknown]>;
  findUnique?: jest.Mock<Promise<unknown>, [unknown]>;
};

function makeService(systemSettings: SystemSettingsMocks) {
  const upsert =
    systemSettings.upsert ??
    jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({});
  const findUnique =
    systemSettings.findUnique ??
    jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue(null);
  const prisma = {
    systemSettings: { upsert, findUnique },
  } as unknown as PrismaService;
  return { service: new SiesaSyncHealthService(prisma), prisma };
}

describe('SiesaSyncHealthService', () => {
  it('is unhealthy when there is no recorded successful sync', async () => {
    const { service } = makeService({
      findUnique: jest.fn().mockResolvedValue(null),
    });

    const health = await service.getHealth();

    expect(health.isHealthy).toBe(false);
    expect(health.lastSyncSuccessAt).toBeNull();
  });

  it('is healthy when the last success was recent and there is no pending error', async () => {
    const { service } = makeService({
      findUnique: jest.fn().mockResolvedValue({
        siesaLastSyncSuccessAt: new Date(),
        siesaLastSyncError: null,
      }),
    });

    const health = await service.getHealth();

    expect(health.isHealthy).toBe(true);
  });

  it('is unhealthy when the last success is older than 24h', async () => {
    const staleDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
    const { service } = makeService({
      findUnique: jest.fn().mockResolvedValue({
        siesaLastSyncSuccessAt: staleDate,
        siesaLastSyncError: null,
      }),
    });

    const health = await service.getHealth();

    expect(health.isHealthy).toBe(false);
  });

  it('is unhealthy when there is a pending error even if the last success was recent', async () => {
    const { service } = makeService({
      findUnique: jest.fn().mockResolvedValue({
        siesaLastSyncSuccessAt: new Date(),
        siesaLastSyncError: 'timeout',
      }),
    });

    const health = await service.getHealth();

    expect(health.isHealthy).toBe(false);
    expect(health.lastSyncError).toBe('timeout');
  });

  it('recordSuccess clears any previously recorded error', async () => {
    const upsert = jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({});
    const { service } = makeService({ upsert });

    await service.recordSuccess();

    type UpsertArgs = {
      update: { siesaLastSyncErrorAt: null; siesaLastSyncError: null };
    };
    const [args] = upsert.mock.calls;
    const { update } = args[0] as UpsertArgs;
    expect(update.siesaLastSyncErrorAt).toBeNull();
    expect(update.siesaLastSyncError).toBeNull();
  });
});
