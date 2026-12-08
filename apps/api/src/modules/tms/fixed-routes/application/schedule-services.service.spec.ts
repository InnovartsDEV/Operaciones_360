import { NotFoundException } from '@nestjs/common';
import type { ScheduleServicesQuery } from '@repo/shared';
import type { ScheduledService } from '../domain/entities/scheduled-service.entity';
import { ScheduleServicesService } from './schedule-services.service';
import { ServiceAddressResolver } from './service-address.resolver';

const ORG = 'org-1';
const START = '2026-09-28';
const END = '2026-10-04';

function makeService(
  overrides: Partial<ScheduledService> = {},
): ScheduledService {
  return {
    id: 'ss-1',
    organizationId: ORG,
    sourceType: 'FIXED_ROUTE',
    status: 'PROGRAMADO',
    priority: 'MEDIA',
    fixedRouteId: 'route-1',
    fixedRouteStopId: 'stop-1',
    vehicleId: 'veh-1',
    clientId: 'client-1',
    driverId: 'drv-1',
    serviceDate: new Date('2026-09-28T00:00:00.000Z'),
    pickupTime: null,
    driverName: null,
    label: null,
    estimatedLoad: 5,
    serviceNumber: 'SRV-1',
    notificationEmail: null,
    notificationSentAt: null,
    externalRequestId: null,
    confirmedAt: null,
    startedAt: null,
    arrivedAt: null,
    completedAt: null,
    completedByDriverId: null,
    createdAt: new Date('2026-09-27T10:00:00.000Z'),
    crew: [],
    wasteTypes: [],
    ...overrides,
  };
}

function makeQuery(
  overrides: Partial<ScheduleServicesQuery> = {},
): ScheduleServicesQuery {
  return { from: START, end: END, limit: 25, offset: 0, ...overrides };
}

function build(
  options: {
    services?: ScheduledService[];
    total?: number;
    withPorts?: boolean;
    assignments?: { driverId: string; vehicleId: string; isActive: boolean }[];
  } = {},
) {
  const services = options.services ?? [makeService()];
  const scheduledServices = {
    findPage: jest.fn().mockResolvedValue({
      items: services,
      total: options.total ?? 1,
      previousVehicleId: null,
    }),
    summarizeRange: jest
      .fn()
      .mockResolvedValue([
        { vehicleId: 'veh-1', date: START, count: 2, load: 9 },
      ]),
    findById: jest.fn().mockResolvedValue(services[0] ?? null),
  };
  const fixedRoutes = {
    findByIds: jest
      .fn()
      .mockResolvedValue([{ id: 'route-1', name: 'Ruta Norte' }]),
    findById: jest.fn().mockResolvedValue({
      id: 'route-1',
      name: 'Ruta Norte',
      zoneId: 'zone-1',
      disposalSiteId: 'site-1',
      weekdays: ['MON', 'WED'],
      stops: [{ id: 'stop-1', lat: 4.5, lng: -74.1, address: null }],
    }),
    findStopsByIds: jest
      .fn()
      .mockResolvedValue([
        { id: 'stop-1', lat: 4.5, lng: -74.1, address: null },
      ]),
  };
  const routeSchedule = {
    materializeForDate: jest.fn().mockResolvedValue(undefined),
  };
  const vehiclesService = {
    findAll: jest.fn().mockResolvedValue([
      {
        id: 'veh-1',
        plate: 'ABC123',
        name: 'Compactador',
        vehicleTypeId: 'type-1',
      },
    ]),
  };
  const driversService = {
    findAll: jest.fn().mockResolvedValue([
      { id: 'drv-1', name: 'Ana Pérez' },
      { id: 'drv-2', name: 'Beto Gómez' },
    ]),
  };
  const vehicleAssignmentsService = {
    findAll: jest.fn().mockResolvedValue(
      (options.assignments ?? []).map((assignment) => ({
        ...assignment,
        deletedAt: null,
      })),
    ),
  };
  const zonesService = {
    findAll: jest
      .fn()
      .mockResolvedValue([{ id: 'zone-1', name: 'Zona Norte' }]),
  };
  const disposalSitesService = {
    findAll: jest.fn().mockResolvedValue([
      {
        id: 'site-1',
        name: 'Parque Ambiental',
        address: 'Km 5 vía al mar',
        lat: 4.61,
        lng: -74.2,
      },
    ]),
  };
  const clientDirectory = {
    findClientName: jest.fn(),
    findClientNames: jest.fn().mockResolvedValue({ 'client-1': 'Acme SAS' }),
    findOrganizationClients: jest.fn(),
  };
  const serviceLocation = {
    findServiceLocations: jest.fn().mockResolvedValue({
      'req-1': { lat: 4.6, lng: -74.2, address: 'Calle 1 # 2-3' },
    }),
  };
  const reference = {
    weekdays: [],
    startDate: null,
    frequencyLabel: null,
    address: 'Carrera 9 # 8-7',
    lat: 4.7,
    lng: -74.3,
    clientAddress: null as string | null,
  };
  const recurringDemand = {
    findClientRecurringReference: jest.fn().mockResolvedValue(reference),
    findClientRecurringReferences: jest
      .fn()
      .mockResolvedValue({ 'client-1': reference }),
  };
  const wasteDetail = {
    findExpectedWaste: jest.fn().mockResolvedValue([
      {
        wasteTypeName: 'Orgánico',
        quantity: 12,
        unitName: 'kg',
        treatmentName: 'Compostaje',
      },
    ]),
  };
  const routeExclusions = {
    findRescheduledOrigins: jest.fn().mockResolvedValue(new Map()),
  };
  const service = new ScheduleServicesService(
    scheduledServices as never,
    fixedRoutes as never,
    routeExclusions as never,
    routeSchedule as never,
    vehiclesService as never,
    driversService as never,
    vehicleAssignmentsService as never,
    zonesService as never,
    disposalSitesService as never,
    clientDirectory as never,
    options.withPorts === false ? undefined : (serviceLocation as never),
    options.withPorts === false ? undefined : (recurringDemand as never),
    options.withPorts === false ? undefined : (wasteDetail as never),
    new ServiceAddressResolver(
      fixedRoutes as never,
      options.withPorts === false ? undefined : (serviceLocation as never),
      options.withPorts === false ? undefined : (recurringDemand as never),
    ),
  );
  return {
    service,
    scheduledServices,
    fixedRoutes,
    routeExclusions,
    routeSchedule,
    serviceLocation,
    recurringDemand,
    reference,
    wasteDetail,
  };
}

describe('ScheduleServicesService.list', () => {
  it('passes the filters to the repository with the requested range', async () => {
    const { service, scheduledServices } = build();

    await service.list(
      ORG,
      makeQuery({
        date: '2026-09-29',
        vehicleId: 'veh-1',
        status: ['PROGRAMADO'],
        priority: ['ALTA'],
        source: 'AD_HOC',
        search: 'abc',
        limit: 10,
        offset: 20,
      }),
    );

    expect(scheduledServices.findPage).toHaveBeenCalledWith(ORG, {
      startDate: START,
      endDate: END,
      date: '2026-09-29',
      vehicleId: 'veh-1',
      driverId: undefined,
      statuses: ['PROGRAMADO'],
      priorities: ['ALTA'],
      source: 'AD_HOC',
      search: 'abc',
      limit: 10,
      offset: 20,
    });
  });

  it('uses a single day when the range has no end', async () => {
    const { service, scheduledServices } = build();

    await service.list(ORG, makeQuery({ from: START, end: undefined }));

    expect(scheduledServices.findPage).toHaveBeenCalledWith(
      ORG,
      expect.objectContaining({ startDate: START, endDate: START }),
    );
  });

  it('enriches each row with vehicle, driver, route and client', async () => {
    const { service } = build();

    const page = await service.list(ORG, makeQuery());

    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({
      vehiclePlate: 'ABC123',
      vehicleName: 'Compactador',
      vehicleTypeId: 'type-1',
      driverDisplayName: 'Ana Pérez',
      fixedRouteName: 'Ruta Norte',
      clientName: 'Acme SAS',
      address: 'Carrera 9 # 8-7',
    });
  });

  it('resolves the addresses of the whole page with a constant number of port calls', async () => {
    const services = Array.from({ length: 10 }, (_, index) =>
      makeService({ id: `ss-${index}`, clientId: `client-${index}` }),
    );
    const { service, fixedRoutes, recurringDemand, serviceLocation } = build({
      services,
      total: 10,
    });

    await service.list(ORG, makeQuery());

    expect(fixedRoutes.findStopsByIds).toHaveBeenCalledTimes(1);
    expect(recurringDemand.findClientRecurringReferences).toHaveBeenCalledTimes(
      1,
    );
    expect(recurringDemand.findClientRecurringReference).not.toHaveBeenCalled();
    expect(serviceLocation.findServiceLocations).not.toHaveBeenCalled();
  });

  it('falls back to the typed driver name and null route for ad hoc services', async () => {
    const { service } = build({
      services: [
        makeService({
          sourceType: 'AD_HOC',
          fixedRouteId: null,
          driverId: null,
          driverName: 'Luis',
        }),
      ],
    });

    const page = await service.list(ORG, makeQuery());

    expect(page.items[0]).toMatchObject({
      driverDisplayName: 'Luis',
      fixedRouteName: null,
    });
  });

  describe('ad hoc services without a driver', () => {
    const adHocWithoutDriver = makeService({
      sourceType: 'AD_HOC',
      fixedRouteId: null,
      driverId: null,
      driverName: null,
    });

    it('falls back to the single active driver assigned to the vehicle', async () => {
      const { service } = build({
        services: [adHocWithoutDriver],
        assignments: [
          { driverId: 'drv-2', vehicleId: 'veh-1', isActive: true },
        ],
      });

      const page = await service.list(ORG, makeQuery());

      expect(page.items[0].driverDisplayName).toBe('Beto Gómez');
    });

    it('keeps the driver empty when the vehicle has several active drivers', async () => {
      const { service } = build({
        services: [adHocWithoutDriver],
        assignments: [
          { driverId: 'drv-1', vehicleId: 'veh-1', isActive: true },
          { driverId: 'drv-2', vehicleId: 'veh-1', isActive: true },
        ],
      });

      const page = await service.list(ORG, makeQuery());

      expect(page.items[0].driverDisplayName).toBeNull();
    });

    it('ignores inactive assignments', async () => {
      const { service } = build({
        services: [adHocWithoutDriver],
        assignments: [
          { driverId: 'drv-2', vehicleId: 'veh-1', isActive: false },
        ],
      });

      const page = await service.list(ORG, makeQuery());

      expect(page.items[0].driverDisplayName).toBeNull();
    });
  });

  it('materializes every day of the range once and reuses it inside the cache window', async () => {
    const { service, routeSchedule } = build();

    await service.list(ORG, makeQuery());
    await service.list(ORG, makeQuery({ offset: 25 }));

    expect(routeSchedule.materializeForDate).toHaveBeenCalledTimes(7);
  });

  it('materializes only the requested day when the range is a single day', async () => {
    const { service, routeSchedule } = build();

    await service.list(ORG, makeQuery({ from: START, end: undefined }));

    expect(routeSchedule.materializeForDate).toHaveBeenCalledTimes(1);
    expect(routeSchedule.materializeForDate).toHaveBeenCalledWith(
      ORG,
      new Date('2026-09-28T00:00:00.000Z'),
    );
  });

  it('resolves the rescheduled origin of fixed route rows in one lookup', async () => {
    const services = [
      makeService({ id: 'ss-1' }),
      makeService({ id: 'ss-2', fixedRouteStopId: 'stop-2' }),
      makeService({
        id: 'ss-3',
        sourceType: 'AD_HOC',
        fixedRouteId: null,
        fixedRouteStopId: null,
      }),
    ];
    const { service, routeExclusions } = build({ services, total: 3 });
    routeExclusions.findRescheduledOrigins.mockResolvedValue(
      new Map([['ss-1', new Date('2026-09-28T00:00:00.000Z')]]),
    );

    const page = await service.list(ORG, makeQuery());

    expect(routeExclusions.findRescheduledOrigins).toHaveBeenCalledTimes(1);
    expect(routeExclusions.findRescheduledOrigins).toHaveBeenCalledWith([
      'ss-1',
      'ss-2',
    ]);
    expect(page.items.map((item) => item.rescheduledFrom)).toEqual([
      '2026-09-28',
      null,
      null,
    ]);
  });

  it('returns an empty page without looking up catalogs', async () => {
    const { service, fixedRoutes } = build({ services: [], total: 0 });

    await expect(service.list(ORG, makeQuery())).resolves.toEqual({
      items: [],
      total: 0,
      previousVehicleId: null,
    });
    expect(fixedRoutes.findByIds).not.toHaveBeenCalled();
  });
});

describe('ScheduleServicesService.summary', () => {
  it('summarizes the seven days of the week', async () => {
    const { service, scheduledServices } = build();

    const summary = await service.summary(ORG, START);

    expect(scheduledServices.summarizeRange).toHaveBeenCalledWith(
      ORG,
      START,
      '2026-10-04',
    );
    expect(summary).toEqual([
      { vehicleId: 'veh-1', date: START, count: 2, load: 9 },
    ]);
  });
});

describe('ScheduleServicesService.detail', () => {
  it('throws NotFound for an unknown service or another organization', async () => {
    const missing = build();
    missing.scheduledServices.findById.mockResolvedValue(null);
    await expect(missing.service.detail(ORG, 'x')).rejects.toBeInstanceOf(
      NotFoundException,
    );

    const foreign = build({
      services: [makeService({ organizationId: 'other' })],
    });
    await expect(foreign.service.detail(ORG, 'ss-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('uses the client recurring address and the route data for a fixed route service', async () => {
    const { service, wasteDetail } = build();

    const detail = await service.detail(ORG, 'ss-1');

    expect(detail).toMatchObject({
      serviceId: 'ss-1',
      address: 'Carrera 9 # 8-7',
      lat: 4.7,
      lng: -74.3,
      zoneName: 'Zona Norte',
      disposalSiteName: 'Parque Ambiental',
      disposalSiteAddress: 'Km 5 vía al mar',
      disposalSiteLat: 4.61,
      disposalSiteLng: -74.2,
      fixedRouteName: 'Ruta Norte',
      weekdays: ['MON', 'WED'],
      expectedWaste: [],
      rescheduledFrom: null,
    });
    expect(wasteDetail.findExpectedWaste).not.toHaveBeenCalled();
  });

  it('reports the original date of a rescheduled fixed route service', async () => {
    const { service, routeExclusions } = build();
    routeExclusions.findRescheduledOrigins.mockResolvedValue(
      new Map([['ss-1', new Date('2026-09-28T00:00:00.000Z')]]),
    );

    const detail = await service.detail(ORG, 'ss-1');

    expect(detail.rescheduledFrom).toBe('2026-09-28');
  });

  it('prefers the stop address over the client address for a fixed route service', async () => {
    const { service, fixedRoutes, reference } = build();
    fixedRoutes.findStopsByIds.mockResolvedValue([
      { id: 'stop-1', lat: 4.5, lng: -74.1, address: 'Parada 1' },
    ]);
    reference.clientAddress = 'Cliente 1';

    const detail = await service.detail(ORG, 'ss-1');

    expect(detail.address).toBe('Parada 1');
  });

  it('falls back to the client address when the stop has none', async () => {
    const { service, reference } = build();
    reference.clientAddress = 'Cliente 1';

    const detail = await service.detail(ORG, 'ss-1');

    expect(detail.address).toBe('Cliente 1');
  });

  it('uses the request location and expected waste for an ad hoc service', async () => {
    const { service, serviceLocation, wasteDetail } = build({
      services: [
        makeService({
          sourceType: 'AD_HOC',
          fixedRouteId: null,
          fixedRouteStopId: null,
          externalRequestId: 'req-1',
        }),
      ],
    });

    const detail = await service.detail(ORG, 'ss-1');

    expect(serviceLocation.findServiceLocations).toHaveBeenCalledWith(ORG, [
      'req-1',
    ]);
    expect(detail.address).toBe('Calle 1 # 2-3');
    expect(detail.expectedWaste).toEqual([
      {
        wasteTypeName: 'Orgánico',
        quantity: 12,
        unitName: 'kg',
        treatmentName: 'Compostaje',
      },
    ]);
    expect(wasteDetail.findExpectedWaste).toHaveBeenCalledWith(ORG, 'req-1');
  });

  it('works without the optional host ports', async () => {
    const { service } = build({ withPorts: false });

    const detail = await service.detail(ORG, 'ss-1');

    expect(detail.address).toBeNull();
    expect(detail.lat).toBe(4.5);
    expect(detail.expectedWaste).toEqual([]);
  });
});
