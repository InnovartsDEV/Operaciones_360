import { ConflictException } from '@nestjs/common';
import { RouteScheduleService } from './route-schedule.service';
import type { FixedRouteRepositoryPort } from '../domain/ports/fixed-route.repository.port';
import type { ScheduledServiceRepositoryPort } from '../domain/ports/scheduled-service.repository.port';
import type { RouteExclusionRepositoryPort } from '../domain/ports/route-exclusion.repository.port';

function makeService(overrides: {
  findActiveByWeekday?: jest.Mock;
  findByDate?: jest.Mock;
  upsert?: jest.Mock;
  findExcludedStopIds?: jest.Mock;
  hasCompletedForStopAndDate?: jest.Mock;
  deleteByStopAndDate?: jest.Mock;
  createExclusion?: jest.Mock;
}) {
  const fixedRouteRepository = {
    findActiveByWeekday:
      overrides.findActiveByWeekday ?? jest.fn().mockResolvedValue([]),
    findStopById: jest
      .fn()
      .mockResolvedValue({ id: 'stop-1', fixedRouteId: 'route-1' }),
    findById: jest
      .fn()
      .mockResolvedValue({ id: 'route-1', organizationId: 'org-1' }),
  } as unknown as FixedRouteRepositoryPort;
  const scheduledServiceRepository = {
    findByDate: overrides.findByDate ?? jest.fn().mockResolvedValue([]),
    upsert: overrides.upsert ?? jest.fn().mockResolvedValue({}),
    deleteByStopAndDate:
      overrides.deleteByStopAndDate ?? jest.fn().mockResolvedValue(undefined),
    hasCompletedForStopAndDate:
      overrides.hasCompletedForStopAndDate ??
      jest.fn().mockResolvedValue(false),
    findByVehicleAndDate: jest.fn(),
    upsertAdHoc: jest.fn(),
    deleteByExternalRequestId: jest.fn(),
    findByExternalRequestId: jest.fn(),
  } as unknown as ScheduledServiceRepositoryPort;
  const routeExclusionRepository = {
    findExcludedStopIds:
      overrides.findExcludedStopIds ?? jest.fn().mockResolvedValue([]),
    existsForStopAndDate: jest.fn().mockResolvedValue(false),
    create:
      overrides.createExclusion ??
      jest.fn().mockResolvedValue({ id: 'exclusion-1' }),
  } as unknown as RouteExclusionRepositoryPort;

  const clientDirectory = {
    findClientName: jest.fn().mockResolvedValue(null),
    findClientNames: jest.fn().mockResolvedValue({}),
    findOrganizationClients: jest.fn().mockResolvedValue({}),
  };

  const notUsed = undefined as never;

  return new RouteScheduleService(
    fixedRouteRepository,
    scheduledServiceRepository,
    routeExclusionRepository,
    notUsed,
    notUsed,
    notUsed,
    notUsed,
    notUsed,
    clientDirectory,
  );
}

describe('RouteScheduleService', () => {
  describe('getSchedule', () => {
    it('returns the scheduled services for a single day (fixed-route and ad-hoc alike)', async () => {
      const findByDate = jest.fn().mockResolvedValue([
        { id: 'ss-1', clientId: 'c-1', sourceType: 'FIXED_ROUTE' },
        { id: 'ss-2', clientId: null, sourceType: 'AD_HOC' },
      ]);
      const service = makeService({ findByDate });

      const result = await service.getSchedule('org-1', '2026-08-27');

      expect(result.date).toBe('2026-08-27');
      expect(result.services).toEqual([
        { id: 'ss-1', clientId: 'c-1', sourceType: 'FIXED_ROUTE' },
        { id: 'ss-2', clientId: null, sourceType: 'AD_HOC' },
      ]);
    });
  });

  describe('getWeek', () => {
    it('returns 7 days each with a services array', async () => {
      const service = makeService({});

      const result = await service.getWeek('org-1', '2026-08-24');

      expect(result).toHaveLength(7);
      expect(result[0].date).toBe('2026-08-24');
      expect(result[6].date).toBe('2026-08-30');
      for (const day of result) {
        expect(day).toHaveProperty('services');
      }
    });
  });

  describe('generateForDate (via getSchedule)', () => {
    it('skips upserting scheduled services for excluded stops', async () => {
      const upsert = jest.fn().mockResolvedValue({});
      const findActiveByWeekday = jest.fn().mockResolvedValue([
        {
          id: 'route-1',
          vehicleId: 'veh-1',
          stops: [
            { id: 'stop-1', fixedRouteId: 'route-1', clientId: 'c-1' },
            { id: 'stop-2', fixedRouteId: 'route-1', clientId: 'c-2' },
          ],
        },
      ]);
      const findExcludedStopIds = jest.fn().mockResolvedValue(['stop-2']);
      const service = makeService({
        findActiveByWeekday,
        upsert,
        findExcludedStopIds,
      });

      await service.getSchedule('org-1', '2026-08-27');

      expect(upsert).toHaveBeenCalledTimes(1);
      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({ fixedRouteStopId: 'stop-1' }),
      );
    });

    it('asks the repository for routes in effect on the requested date', async () => {
      const findActiveByWeekday = jest.fn().mockResolvedValue([]);
      const service = makeService({ findActiveByWeekday });

      await service.getSchedule('org-1', '2026-08-27');

      expect(findActiveByWeekday).toHaveBeenCalledWith(
        'org-1',
        'Jue',
        new Date('2026-08-27T00:00:00.000Z'),
      );
    });
  });

  describe('excludeService', () => {
    const dto = {
      fixedRouteStopId: 'stop-1',
      date: '2026-08-27',
      reason: 'Cliente cerrado',
    };

    it('creates the exclusion and removes the scheduled service', async () => {
      const createExclusion = jest
        .fn()
        .mockResolvedValue({ id: 'exclusion-1' });
      const deleteByStopAndDate = jest.fn().mockResolvedValue(undefined);
      const service = makeService({ createExclusion, deleteByStopAndDate });

      await service.excludeService('org-1', dto);

      expect(createExclusion).toHaveBeenCalled();
      expect(deleteByStopAndDate).toHaveBeenCalledWith(
        'stop-1',
        new Date('2026-08-27T00:00:00.000Z'),
      );
    });

    it('rejects excluding a service whose collection was already recorded', async () => {
      const createExclusion = jest.fn();
      const deleteByStopAndDate = jest.fn();
      const service = makeService({
        hasCompletedForStopAndDate: jest.fn().mockResolvedValue(true),
        createExclusion,
        deleteByStopAndDate,
      });

      await expect(service.excludeService('org-1', dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(createExclusion).not.toHaveBeenCalled();
      expect(deleteByStopAndDate).not.toHaveBeenCalled();
    });
  });
});
