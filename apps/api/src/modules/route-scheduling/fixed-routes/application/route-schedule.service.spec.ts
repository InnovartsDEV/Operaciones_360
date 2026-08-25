import { RouteScheduleService } from './route-schedule.service';
import type { FixedRouteRepositoryPort } from '../domain/ports/fixed-route.repository.port';
import type { ScheduledServiceRepositoryPort } from '../domain/ports/scheduled-service.repository.port';
import type { RouteExclusionRepositoryPort } from '../domain/ports/route-exclusion.repository.port';
import type { ExclusiveDemandPort } from '../../domain/ports/exclusive-demand.port';

function makeService(overrides: {
  findActiveByWeekday?: jest.Mock;
  findByDate?: jest.Mock;
  upsert?: jest.Mock;
  findExcludedStopIds?: jest.Mock;
  findCommitmentsByDate?: jest.Mock;
}) {
  const fixedRouteRepository = {
    findActiveByWeekday:
      overrides.findActiveByWeekday ?? jest.fn().mockResolvedValue([]),
    findStopById: jest.fn(),
    findById: jest.fn(),
  } as unknown as FixedRouteRepositoryPort;
  const scheduledServiceRepository = {
    findByDate: overrides.findByDate ?? jest.fn().mockResolvedValue([]),
    upsert: overrides.upsert ?? jest.fn().mockResolvedValue({}),
    deleteByStopAndDate: jest.fn(),
    findByVehicleAndDate: jest.fn(),
  } as unknown as ScheduledServiceRepositoryPort;
  const routeExclusionRepository = {
    findExcludedStopIds:
      overrides.findExcludedStopIds ?? jest.fn().mockResolvedValue([]),
    existsForStopAndDate: jest.fn().mockResolvedValue(false),
    create: jest.fn(),
  } as unknown as RouteExclusionRepositoryPort;
  const exclusiveDemand = {
    findCommitmentsByDate:
      overrides.findCommitmentsByDate ?? jest.fn().mockResolvedValue([]),
    findVehicleLoadsByDate: jest.fn(),
    estimateClientDailyLoad: jest.fn(),
  } as unknown as ExclusiveDemandPort;

  return new RouteScheduleService(
    fixedRouteRepository,
    scheduledServiceRepository,
    routeExclusionRepository,
    exclusiveDemand,
  );
}

describe('RouteScheduleService', () => {
  describe('getSchedule', () => {
    it('returns both route services and exclusive services for a single day', async () => {
      const findByDate = jest
        .fn()
        .mockResolvedValue([{ id: 'ss-1', clientId: 'c-1' }]);
      const findCommitmentsByDate = jest
        .fn()
        .mockResolvedValue([{ id: 'wr-1', folio: 'RCH-1' }]);
      const service = makeService({ findByDate, findCommitmentsByDate });

      const result = await service.getSchedule('org-1', '2026-08-27');

      expect(result.date).toBe('2026-08-27');
      expect(result.services).toEqual([{ id: 'ss-1', clientId: 'c-1' }]);
      expect(result.exclusiveServices).toEqual([
        { id: 'wr-1', folio: 'RCH-1' },
      ]);
    });
  });

  describe('getWeek', () => {
    it('returns 7 days each with services and exclusiveServices', async () => {
      const service = makeService({});

      const result = await service.getWeek('org-1', '2026-08-24');

      expect(result).toHaveLength(7);
      expect(result[0].date).toBe('2026-08-24');
      expect(result[6].date).toBe('2026-08-30');
      for (const day of result) {
        expect(day).toHaveProperty('services');
        expect(day).toHaveProperty('exclusiveServices');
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
  });
});
