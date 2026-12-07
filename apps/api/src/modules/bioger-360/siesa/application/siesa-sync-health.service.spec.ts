import { BadRequestException } from '@nestjs/common';
import {
  SiesaSyncHealthService,
  initialSiesaVerified,
} from './siesa-sync-health.service';
import type { PrismaService } from '../../../platform/prisma/prisma.service';

type IntegrationMocks = {
  findUnique?: jest.Mock<Promise<unknown>, [unknown]>;
  findMany?: jest.Mock<Promise<unknown>, [unknown]>;
  updateMany?: jest.Mock<Promise<unknown>, [unknown]>;
};

function makeService(organizationIntegration: IntegrationMocks = {}) {
  const findUnique =
    organizationIntegration.findUnique ??
    jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue(null);
  const findMany =
    organizationIntegration.findMany ??
    jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue([]);
  const updateMany =
    organizationIntegration.updateMany ??
    jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({ count: 1 });
  const prisma = {
    organizationIntegration: { findUnique, findMany, updateMany },
  } as unknown as PrismaService;
  return {
    service: new SiesaSyncHealthService(prisma),
    prisma,
    findUnique,
    updateMany,
  };
}

describe('SiesaSyncHealthService', () => {
  describe('health', () => {
    it('is unhealthy when there is no recorded successful sync', async () => {
      const { service } = makeService({
        findUnique: jest.fn().mockResolvedValue(null),
      });

      const health = await service.getHealth('org-1');

      expect(health.isHealthy).toBe(false);
      expect(health.lastSyncSuccessAt).toBeNull();
    });

    it('is healthy when the last success was recent and there is no pending error', async () => {
      const { service } = makeService({
        findUnique: jest.fn().mockResolvedValue({
          lastSyncSuccessAt: new Date(),
          lastSyncError: null,
        }),
      });

      expect((await service.getHealth('org-1')).isHealthy).toBe(true);
    });

    it('is unhealthy when the last success is older than 24h', async () => {
      const { service } = makeService({
        findUnique: jest.fn().mockResolvedValue({
          lastSyncSuccessAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
          lastSyncError: null,
        }),
      });

      expect((await service.getHealth('org-1')).isHealthy).toBe(false);
    });

    it('is unhealthy when there is a pending error even if the last success was recent', async () => {
      const { service } = makeService({
        findUnique: jest.fn().mockResolvedValue({
          lastSyncSuccessAt: new Date(),
          lastSyncError: 'timeout',
        }),
      });

      const health = await service.getHealth('org-1');

      expect(health.isHealthy).toBe(false);
      expect(health.lastSyncError).toBe('timeout');
    });

    it('reads the health of the requested organization', async () => {
      const { service, findUnique } = makeService();

      await service.getHealth('org-7');

      expect(findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId_provider: {
              organizationId: 'org-7',
              provider: 'SIESA',
            },
          },
        }),
      );
    });
  });

  describe('recording a sync', () => {
    it('recordSuccess clears any previously recorded error of that organization', async () => {
      const { service, updateMany } = makeService();

      await service.recordSuccess('org-1');

      const [args] = updateMany.mock.calls[0] as [
        { where: unknown; data: Record<string, unknown> },
      ];
      expect(args.where).toEqual({
        organizationId: 'org-1',
        provider: 'SIESA',
      });
      expect(args.data.lastSyncErrorAt).toBeNull();
      expect(args.data.lastSyncError).toBeNull();
    });

    it('only updates an existing integration, so recording never enables Siesa', async () => {
      const { service, updateMany } = makeService();

      await service.recordFailure('org-1', 'x'.repeat(800));

      expect(updateMany).toHaveBeenCalledTimes(1);
      const [args] = updateMany.mock.calls[0] as [
        { data: { lastSyncError: string } },
      ];
      expect(args.data.lastSyncError).toHaveLength(500);
    });
  });

  describe('optional integration', () => {
    it('is disabled for an organization without integration row', async () => {
      const { service } = makeService({
        findUnique: jest.fn().mockResolvedValue(null),
      });

      expect(await service.isEnabled('org-new')).toBe(false);
      await expect(service.assertEnabled('org-new')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('is disabled when the integration exists but is turned off', async () => {
      const { service } = makeService({
        findUnique: jest.fn().mockResolvedValue({ enabled: false }),
      });

      expect(await service.isEnabled('org-1')).toBe(false);
    });

    it('is enabled when the integration is turned on', async () => {
      const { service } = makeService({
        findUnique: jest.fn().mockResolvedValue({ enabled: true }),
      });

      expect(await service.isEnabled('org-1')).toBe(true);
      await expect(service.assertEnabled('org-1')).resolves.toBeUndefined();
    });

    it('new clients wait for Siesa only when the organization has Siesa', async () => {
      const withSiesa = makeService({
        findUnique: jest.fn().mockResolvedValue({ enabled: true }),
      });
      const withoutSiesa = makeService({
        findUnique: jest.fn().mockResolvedValue(null),
      });

      expect(await initialSiesaVerified(withSiesa.prisma, 'org-1')).toBe(false);
      expect(await initialSiesaVerified(withoutSiesa.prisma, 'org-2')).toBe(
        true,
      );
    });
  });
});
