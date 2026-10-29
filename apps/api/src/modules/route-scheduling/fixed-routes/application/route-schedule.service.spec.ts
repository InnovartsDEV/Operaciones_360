import { ConflictException } from '@nestjs/common';
import {
  RouteStopAlreadyExcludedError,
  ScheduledServiceHasCollectionError,
} from '../domain/ports/scheduled-service.repository.port';
import { RouteScheduleService } from './route-schedule.service';
import type { FixedRouteRepositoryPort } from '../domain/ports/fixed-route.repository.port';
import type { ScheduledServiceRepositoryPort } from '../domain/ports/scheduled-service.repository.port';
import type { RouteExclusionRepositoryPort } from '../domain/ports/route-exclusion.repository.port';

function makeService(overrides: {
  findActiveByWeekday?: jest.Mock;
  findByDate?: jest.Mock;
  upsert?: jest.Mock;
  findExcludedStopIds?: jest.Mock;
  findRescheduledOrigins?: jest.Mock;
  excludeStopOnDate?: jest.Mock;
  findContractWindows?: jest.Mock;
  findClientNames?: jest.Mock;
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
    excludeStopOnDate:
      overrides.excludeStopOnDate ??
      jest.fn().mockResolvedValue({ id: 'exclusion-1' }),
    findByVehicleAndDate: jest.fn(),
    upsertAdHoc: jest.fn(),
    deleteByExternalRequestId: jest.fn(),
    findByExternalRequestId: jest.fn(),
  } as unknown as ScheduledServiceRepositoryPort;
  const routeExclusionRepository = {
    findExcludedStopIds:
      overrides.findExcludedStopIds ?? jest.fn().mockResolvedValue([]),
    findRescheduledOrigins:
      overrides.findRescheduledOrigins ??
      jest.fn().mockResolvedValue(new Map()),
  } as unknown as RouteExclusionRepositoryPort;

  const clientDirectory = {
    findClientName: jest.fn().mockResolvedValue(null),
    findClientNames:
      overrides.findClientNames ?? jest.fn().mockResolvedValue({}),
    findOrganizationClients: jest.fn().mockResolvedValue({}),
    findClientIdsBySearch: jest.fn().mockResolvedValue([]),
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
    overrides.findContractWindows
      ? { findContractWindows: overrides.findContractWindows }
      : undefined,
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
        {
          id: 'ss-1',
          clientId: 'c-1',
          sourceType: 'FIXED_ROUTE',
          rescheduledFrom: null,
        },
        {
          id: 'ss-2',
          clientId: null,
          sourceType: 'AD_HOC',
          rescheduledFrom: null,
        },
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
            {
              id: 'stop-1',
              fixedRouteId: 'route-1',
              clientId: 'c-1',
              wasteTypes: [],
            },
            {
              id: 'stop-2',
              fixedRouteId: 'route-1',
              clientId: 'c-2',
              wasteTypes: [],
            },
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

    it('continues with the next stop when the upsert finds a late exclusion', async () => {
      const upsert = jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({});
      const findActiveByWeekday = jest.fn().mockResolvedValue([
        {
          id: 'route-1',
          vehicleId: 'veh-1',
          stops: [
            {
              id: 'stop-1',
              fixedRouteId: 'route-1',
              clientId: 'c-1',
              wasteTypes: [],
            },
            {
              id: 'stop-2',
              fixedRouteId: 'route-1',
              clientId: 'c-2',
              wasteTypes: [],
            },
          ],
        },
      ]);
      const service = makeService({ findActiveByWeekday, upsert });

      await expect(
        service.getSchedule('org-1', '2026-08-27'),
      ).resolves.toBeDefined();

      expect(upsert).toHaveBeenCalledTimes(2);
      expect(upsert).toHaveBeenLastCalledWith(
        expect.objectContaining({ fixedRouteStopId: 'stop-2' }),
      );
    });

    it('adds rescheduledFrom to every service of the week in one query', async () => {
      const findByDate = jest
        .fn()
        .mockResolvedValueOnce([
          { id: 'ss-moved', sourceType: 'FIXED_ROUTE', clientId: null },
        ])
        .mockResolvedValue([
          { id: 'ss-adhoc', sourceType: 'AD_HOC', clientId: null },
        ]);
      const findRescheduledOrigins = jest
        .fn()
        .mockResolvedValue(
          new Map([['ss-moved', new Date('2026-10-26T00:00:00.000Z')]]),
        );
      const service = makeService({ findByDate, findRescheduledOrigins });

      const days = await service.getWeek('org-1', '2026-10-26');

      expect(findRescheduledOrigins).toHaveBeenCalledTimes(1);
      expect(findRescheduledOrigins).toHaveBeenCalledWith(['ss-moved']);
      expect(days[0].services[0].rescheduledFrom).toBe('2026-10-26');
      expect(days[1].services[0].rescheduledFrom).toBeNull();
    });

    it('adds rescheduledFrom to the services of a single day', async () => {
      const findByDate = jest
        .fn()
        .mockResolvedValue([
          { id: 'ss-moved', sourceType: 'FIXED_ROUTE', clientId: null },
        ]);
      const findRescheduledOrigins = jest
        .fn()
        .mockResolvedValue(
          new Map([['ss-moved', new Date('2026-10-26T00:00:00.000Z')]]),
        );
      const service = makeService({ findByDate, findRescheduledOrigins });

      const day = await service.getSchedule('org-1', '2026-10-27');

      expect(day.services[0].rescheduledFrom).toBe('2026-10-26');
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

    it('delegates the exclusion to the repository and returns it', async () => {
      const excludeStopOnDate = jest
        .fn()
        .mockResolvedValue({ id: 'exclusion-1' });
      const service = makeService({ excludeStopOnDate });

      const result = await service.excludeService('org-1', dto);

      expect(result).toEqual({ id: 'exclusion-1' });
      expect(excludeStopOnDate).toHaveBeenCalledWith({
        organizationId: 'org-1',
        fixedRouteStopId: 'stop-1',
        date: new Date('2026-08-27T00:00:00.000Z'),
        reason: 'Cliente cerrado',
      });
    });

    it('maps a recorded collection to a 409 conflict', async () => {
      const service = makeService({
        excludeStopOnDate: jest
          .fn()
          .mockRejectedValue(new ScheduledServiceHasCollectionError()),
      });

      const promise = service.excludeService('org-1', dto);

      await expect(promise).rejects.toBeInstanceOf(ConflictException);
      await expect(promise).rejects.toThrow(
        'No se puede excluir un servicio que ya tiene la recolección registrada.',
      );
    });

    it('maps an already excluded stop to a 409 conflict', async () => {
      const service = makeService({
        excludeStopOnDate: jest
          .fn()
          .mockRejectedValue(new RouteStopAlreadyExcludedError()),
      });

      const promise = service.excludeService('org-1', dto);

      await expect(promise).rejects.toBeInstanceOf(ConflictException);
      await expect(promise).rejects.toThrow(
        'Este servicio ya está excluido para esa fecha.',
      );
    });

    it('rethrows unexpected errors untouched', async () => {
      const boom = new Error('boom');
      const service = makeService({
        excludeStopOnDate: jest.fn().mockRejectedValue(boom),
      });

      await expect(service.excludeService('org-1', dto)).rejects.toBe(boom);
    });
  });
});

describe('RouteScheduleService contract validity', () => {
  const biogerRoute = {
    id: 'route-1',
    name: 'Ruta Norte',
    vehicleId: 'veh-1',
    driverId: 'drv-1',
    clientId: null,
    stops: [
      {
        id: 'stop-1',
        fixedRouteId: 'route-1',
        clientId: 'c-1',
        wasteTypes: [],
      },
      {
        id: 'stop-2',
        fixedRouteId: 'route-1',
        clientId: 'c-2',
        wasteTypes: [],
      },
      {
        id: 'stop-3',
        fixedRouteId: 'route-1',
        clientId: 'c-3',
        wasteTypes: [],
      },
    ],
  };

  it('does not generate services for stops outside the client contract and reports them', async () => {
    const upsert = jest.fn().mockResolvedValue({});
    const findContractWindows = jest.fn().mockResolvedValue(
      new Map([
        ['c-1', [{ start: '2026-01-01', end: '2026-12-31' }]],
        ['c-2', [{ start: '2026-01-01', end: '2026-08-26' }]],
      ]),
    );
    const service = makeService({
      findActiveByWeekday: jest.fn().mockResolvedValue([biogerRoute]),
      upsert,
      findContractWindows,
      findClientNames: jest.fn().mockResolvedValue({ 'c-2': 'Cliente Dos' }),
    });

    const day = await service.getSchedule('org-1', '2026-08-27');

    expect(
      upsert.mock.calls.map((call: [{ clientId: string }]) => call[0].clientId),
    ).toEqual(['c-1', 'c-3']);
    expect(day.outOfContract).toEqual([
      {
        fixedRouteId: 'route-1',
        fixedRouteName: 'Ruta Norte',
        fixedRouteStopId: 'stop-2',
        clientId: 'c-2',
        clientName: 'Cliente Dos',
      },
    ]);
  });

  it('keeps client-fleet routes out of the contract check', async () => {
    const upsert = jest.fn().mockResolvedValue({});
    const findContractWindows = jest.fn().mockResolvedValue(new Map());
    const service = makeService({
      findActiveByWeekday: jest
        .fn()
        .mockResolvedValue([{ ...biogerRoute, clientId: 'c-9' }]),
      upsert,
      findContractWindows,
    });

    const day = await service.getSchedule('org-1', '2026-08-27');

    expect(findContractWindows).not.toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledTimes(3);
    expect(day.outOfContract).toEqual([]);
  });
});
