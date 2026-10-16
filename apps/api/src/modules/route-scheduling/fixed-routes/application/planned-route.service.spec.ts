import { PlannedRouteService } from './planned-route.service';
import type { RouteScheduleService } from './route-schedule.service';
import type { ScheduledServiceRepositoryPort } from '../domain/ports/scheduled-service.repository.port';
import type { FixedRouteRepositoryPort } from '../domain/ports/fixed-route.repository.port';
import type { ScheduledService } from '../domain/entities/scheduled-service.entity';
import type {
  FixedRoute,
  FixedRouteStop,
} from '../domain/entities/fixed-route.entity';
import type { ServiceLocationPort } from '../../domain/ports/service-location.port';
import type { RecurringDemandPort } from '../../domain/ports/recurring-demand.port';
import type { ClientDirectoryPort } from '../../domain/ports/client-directory.port';

function makeService(
  overrides: Partial<ScheduledService> = {},
): ScheduledService {
  return {
    id: 'ss-1',
    organizationId: 'org-1',
    sourceType: 'AD_HOC',
    status: 'PROGRAMADO',
    priority: 'MEDIA',
    fixedRouteId: null,
    fixedRouteStopId: null,
    vehicleId: 'veh-1',
    clientId: null,
    driverId: null,
    serviceDate: new Date('2026-08-27T00:00:00.000Z'),
    pickupTime: null,
    durationMinutes: null,
    driverName: null,
    label: null,
    estimatedLoad: null,
    serviceNumber: null,
    notificationEmail: null,
    notificationSentAt: null,
    externalRequestId: null,
    confirmedAt: null,
    startedAt: null,
    arrivedAt: null,
    completedAt: null,
    completedByDriverId: null,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    crew: [],
    wasteTypes: [],
    ...overrides,
  };
}

function makeStop(overrides: Partial<FixedRouteStop> = {}): FixedRouteStop {
  return {
    id: 'stop-1',
    fixedRouteId: 'route-1',
    clientId: 'client-1',
    lat: 10.4,
    lng: -75.5,
    address: null,
    order: 0,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    ...overrides,
  };
}

function makeRoute(overrides: Partial<FixedRoute> = {}): FixedRoute {
  return {
    id: 'route-1',
    organizationId: 'org-1',
    vehicleId: 'veh-1',
    driverId: 'drv-1',
    disposalSiteId: null,
    zoneId: null,
    name: 'Ruta 1',
    weekdays: ['Mié'],
    startDate: null,
    endDate: null,
    isActive: true,
    deletedAt: null,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    updatedAt: new Date('2026-08-01T00:00:00.000Z'),
    stops: [],
    crew: [],
    ...overrides,
  };
}

function makeHarness({
  services,
  stops = [],
  routes = [],
  serviceLocation,
  recurringDemand,
  clientDirectory,
}: {
  services: ScheduledService[];
  stops?: FixedRouteStop[];
  routes?: FixedRoute[];
  serviceLocation?: ServiceLocationPort;
  recurringDemand?: RecurringDemandPort;
  clientDirectory?: ClientDirectoryPort;
}) {
  const materializeForDate = jest.fn().mockResolvedValue(undefined);
  const routeScheduleService = {
    materializeForDate,
  } as unknown as RouteScheduleService;

  const findByVehicleAndDate = jest.fn().mockResolvedValue(services);
  const scheduledServiceRepository = {
    findByVehicleAndDate,
  } as unknown as ScheduledServiceRepositoryPort;

  const fixedRouteRepository = {
    findStopsByIds: jest.fn().mockResolvedValue(stops),
    findByIds: jest.fn().mockResolvedValue(routes),
  } as unknown as FixedRouteRepositoryPort;

  const service = new PlannedRouteService(
    routeScheduleService,
    scheduledServiceRepository,
    fixedRouteRepository,
    serviceLocation,
    recurringDemand,
    clientDirectory,
  );

  return {
    service,
    materializeForDate,
    findByVehicleAndDate,
    fixedRouteRepository,
  };
}

describe('PlannedRouteService', () => {
  it('calls materializeForDate before reading services', async () => {
    const { service, materializeForDate, findByVehicleAndDate } = makeHarness({
      services: [],
    });

    await service.getPlannedRoute('org-1', '2026-08-27', 'veh-1');

    expect(materializeForDate.mock.invocationCallOrder[0]).toBeLessThan(
      findByVehicleAndDate.mock.invocationCallOrder[0],
    );
  });

  it('orders fixed-route stops by their configured order', async () => {
    const stopA = makeStop({ id: 'stop-a', order: 1 });
    const stopB = makeStop({ id: 'stop-b', order: 0 });
    const services = [
      makeService({
        id: 'ss-a',
        sourceType: 'FIXED_ROUTE',
        fixedRouteId: 'route-1',
        fixedRouteStopId: 'stop-a',
        clientId: 'client-1',
      }),
      makeService({
        id: 'ss-b',
        sourceType: 'FIXED_ROUTE',
        fixedRouteId: 'route-1',
        fixedRouteStopId: 'stop-b',
        clientId: 'client-1',
      }),
    ];
    const { service } = makeHarness({
      services,
      stops: [stopA, stopB],
      routes: [makeRoute()],
    });

    const result = await service.getPlannedRoute(
      'org-1',
      '2026-08-27',
      'veh-1',
    );

    expect(result.stops.map((s) => s.scheduledServiceId)).toEqual([
      'ss-b',
      'ss-a',
    ]);
    expect(result.stops.map((s) => s.sequence)).toEqual([1, 2]);
  });

  it('does not interleave two fixed routes on the same vehicle/day', async () => {
    const services = [
      makeService({
        id: 'ss-route2',
        sourceType: 'FIXED_ROUTE',
        fixedRouteId: 'route-2',
        fixedRouteStopId: 'stop-r2',
        clientId: 'client-1',
      }),
      makeService({
        id: 'ss-route1',
        sourceType: 'FIXED_ROUTE',
        fixedRouteId: 'route-1',
        fixedRouteStopId: 'stop-r1',
        clientId: 'client-1',
      }),
    ];
    const { service } = makeHarness({
      services,
      stops: [
        makeStop({ id: 'stop-r1', fixedRouteId: 'route-1', order: 0 }),
        makeStop({ id: 'stop-r2', fixedRouteId: 'route-2', order: 0 }),
      ],
      routes: [makeRoute({ id: 'route-1' }), makeRoute({ id: 'route-2' })],
    });

    const result = await service.getPlannedRoute(
      'org-1',
      '2026-08-27',
      'veh-1',
    );

    expect(result.stops.map((s) => s.scheduledServiceId)).toEqual([
      'ss-route1',
      'ss-route2',
    ]);
  });

  it('orders AD_HOC services by pickupTime, always after fixed-route stops', async () => {
    const services = [
      makeService({
        id: 'ss-adhoc',
        sourceType: 'AD_HOC',
        clientId: 'client-2',
        pickupTime: '08:00',
        externalRequestId: 'wr-1',
      }),
      makeService({
        id: 'ss-fixed',
        sourceType: 'FIXED_ROUTE',
        fixedRouteId: 'route-1',
        fixedRouteStopId: 'stop-1',
        clientId: 'client-1',
      }),
    ];
    const serviceLocation: ServiceLocationPort = {
      findServiceLocations: jest.fn().mockResolvedValue({
        'wr-1': { lat: 10.1, lng: -75.1, address: 'Addr' },
      }),
    };
    const { service } = makeHarness({
      services,
      stops: [makeStop()],
      routes: [makeRoute()],
      serviceLocation,
    });

    const result = await service.getPlannedRoute(
      'org-1',
      '2026-08-27',
      'veh-1',
    );

    expect(result.stops.map((s) => s.scheduledServiceId)).toEqual([
      'ss-fixed',
      'ss-adhoc',
    ]);
  });

  it('resolves an AD_HOC service with a real externalRequestId via the location port', async () => {
    const services = [
      makeService({
        id: 'ss-adhoc',
        sourceType: 'AD_HOC',
        clientId: 'client-2',
        externalRequestId: 'wr-1',
      }),
    ];
    const findServiceLocations = jest.fn().mockResolvedValue({
      'wr-1': { lat: 10.1, lng: -75.1, address: 'Cra 1' },
    });
    const serviceLocation: ServiceLocationPort = { findServiceLocations };

    const { service } = makeHarness({ services, serviceLocation });

    const result = await service.getPlannedRoute(
      'org-1',
      '2026-08-27',
      'veh-1',
    );

    expect(findServiceLocations).toHaveBeenCalledWith('org-1', ['wr-1']);
    expect(result.stops).toEqual([
      expect.objectContaining({
        scheduledServiceId: 'ss-adhoc',
        locationSource: 'request',
        lat: 10.1,
        lng: -75.1,
        address: 'Cra 1',
      }),
    ]);
  });

  it('does not send native external ids to the location port', async () => {
    const services = [
      makeService({
        id: 'ss-native',
        sourceType: 'AD_HOC',
        clientId: 'client-2',
        externalRequestId: 'native:abc-123',
      }),
    ];
    const findServiceLocations = jest.fn().mockResolvedValue({});
    const serviceLocation: ServiceLocationPort = { findServiceLocations };
    const recurringDemand: RecurringDemandPort = {
      findClientRecurringReference: jest.fn().mockResolvedValue(null),
      findClientRecurringReferences: jest.fn().mockResolvedValue({}),
    };

    const { service } = makeHarness({
      services,
      serviceLocation,
      recurringDemand,
    });

    await service.getPlannedRoute('org-1', '2026-08-27', 'veh-1');

    expect(findServiceLocations).toHaveBeenCalledWith('org-1', []);
  });

  it('falls back to the client estimate for a fixed-route stop without coordinates', async () => {
    const services = [
      makeService({
        id: 'ss-fixed',
        sourceType: 'FIXED_ROUTE',
        fixedRouteId: 'route-1',
        fixedRouteStopId: 'stop-no-pin',
        clientId: 'client-1',
      }),
    ];
    const recurringDemand: RecurringDemandPort = {
      findClientRecurringReference: jest.fn(),
      findClientRecurringReferences: jest.fn().mockResolvedValue({
        'client-1': {
          weekdays: [],
          startDate: null,
          frequencyLabel: null,
          address: 'Estimated address',
          lat: 9.9,
          lng: -74.9,
          clientAddress: null,
        },
      }),
    };

    const { service } = makeHarness({
      services,
      stops: [makeStop({ id: 'stop-no-pin', lat: null, lng: null })],
      routes: [makeRoute()],
      recurringDemand,
    });

    const result = await service.getPlannedRoute(
      'org-1',
      '2026-08-27',
      'veh-1',
    );

    expect(result.stops).toEqual([
      expect.objectContaining({
        locationSource: 'client_estimate',
        lat: 9.9,
        lng: -74.9,
        address: 'Estimated address',
      }),
    ]);
  });

  it('marks a service without a client and without coordinates as unplotted with no_client', async () => {
    const services = [
      makeService({ id: 'ss-orphan', sourceType: 'AD_HOC', clientId: null }),
    ];
    const { service } = makeHarness({ services });

    const result = await service.getPlannedRoute(
      'org-1',
      '2026-08-27',
      'veh-1',
    );

    expect(result.stops).toEqual([]);
    expect(result.unplotted).toEqual([
      expect.objectContaining({
        scheduledServiceId: 'ss-orphan',
        reason: 'no_client',
      }),
    ]);
  });

  it('does not throw when every optional port is missing', async () => {
    const services = [
      makeService({
        id: 'ss-fixed',
        sourceType: 'FIXED_ROUTE',
        fixedRouteId: 'route-1',
        fixedRouteStopId: 'stop-1',
        clientId: 'client-1',
      }),
      makeService({
        id: 'ss-adhoc-no-loc',
        sourceType: 'AD_HOC',
        clientId: 'client-2',
        externalRequestId: 'wr-1',
      }),
    ];
    const { service } = makeHarness({
      services,
      stops: [makeStop()],
      routes: [makeRoute()],
    });

    const result = await service.getPlannedRoute(
      'org-1',
      '2026-08-27',
      'veh-1',
    );

    expect(result.stops).toEqual([
      expect.objectContaining({
        scheduledServiceId: 'ss-fixed',
        locationSource: 'stop',
      }),
    ]);
    expect(result.unplotted).toEqual([
      expect.objectContaining({
        scheduledServiceId: 'ss-adhoc-no-loc',
        reason: 'no_coordinates',
      }),
    ]);
  });

  it('caps client estimate lookups and marks the excess as estimate_limit', async () => {
    const services = Array.from({ length: 27 }, (_, i) =>
      makeService({
        id: `ss-${i}`,
        sourceType: 'AD_HOC',
        clientId: `client-${i}`,
      }),
    );
    const findClientRecurringReferences = jest
      .fn()
      .mockImplementation((_org: string, clientIds: string[]) =>
        Promise.resolve(
          Object.fromEntries(
            clientIds.map((id) => [
              id,
              {
                weekdays: [],
                startDate: null,
                frequencyLabel: null,
                address: null,
                lat: 1,
                lng: 1,
                clientAddress: null,
              },
            ]),
          ),
        ),
      );
    const recurringDemand: RecurringDemandPort = {
      findClientRecurringReference: jest.fn(),
      findClientRecurringReferences,
    };

    const { service } = makeHarness({ services, recurringDemand });

    const result = await service.getPlannedRoute(
      'org-1',
      '2026-08-27',
      'veh-1',
    );

    expect(findClientRecurringReferences).toHaveBeenCalledTimes(1);
    expect(result.stops).toHaveLength(25);
    expect(
      result.unplotted.filter((u) => u.reason === 'estimate_limit'),
    ).toHaveLength(2);
  });

  it('treats a malformed pickupTime as sorting last among AD_HOC services', async () => {
    const services = [
      makeService({
        id: 'ss-bad-time',
        sourceType: 'AD_HOC',
        clientId: 'client-1',
        pickupTime: 'invalid',
        externalRequestId: 'wr-1',
      }),
      makeService({
        id: 'ss-good-time',
        sourceType: 'AD_HOC',
        clientId: 'client-2',
        pickupTime: '10:00',
        externalRequestId: 'wr-2',
      }),
    ];
    const serviceLocation: ServiceLocationPort = {
      findServiceLocations: jest.fn().mockResolvedValue({
        'wr-1': { lat: 1, lng: 1, address: null },
        'wr-2': { lat: 2, lng: 2, address: null },
      }),
    };
    const { service } = makeHarness({ services, serviceLocation });

    const result = await service.getPlannedRoute(
      'org-1',
      '2026-08-27',
      'veh-1',
    );

    expect(result.stops.map((s) => s.scheduledServiceId)).toEqual([
      'ss-good-time',
      'ss-bad-time',
    ]);
  });
});
