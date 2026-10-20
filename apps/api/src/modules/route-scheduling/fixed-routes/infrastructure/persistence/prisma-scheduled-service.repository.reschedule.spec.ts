import {
  FixedRouteRescheduleConflictError,
  FixedRouteStopOccupiedError,
  ScheduledServiceHasResultError,
  ScheduledServiceLockedError,
  ScheduledServiceStaleError,
} from '../../domain/ports/scheduled-service.repository.port';
import { RouteScheduleService } from '../../application/route-schedule.service';
import { PrismaRouteExclusionRepository } from './prisma-route-exclusion.repository';
import { PrismaScheduledServiceRepository } from './prisma-scheduled-service.repository';

type ServiceRow = {
  id: string;
  organizationId: string;
  sourceType: string;
  status: string;
  fixedRouteId: string | null;
  fixedRouteStopId: string | null;
  vehicleId: string;
  clientId: string | null;
  driverId: string | null;
  serviceDate: Date;
  serviceNumber: string | null;
};

type ExclusionRow = {
  id: string;
  organizationId: string;
  fixedRouteStopId: string;
  date: Date;
  reason: string | null;
  rescheduledServiceId: string | null;
  createdAt: Date;
};

type StopDate = { fixedRouteStopId: string; date: Date };

const ROUTE_WEEKDAYS = ['Lun', 'Mié'];
const MONDAY = '2026-10-19';
const TUESDAY = '2026-10-20';
const WEDNESDAY = '2026-10-21';
const THURSDAY = '2026-10-22';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime();

function uniqueViolation() {
  return Object.assign(new Error('Unique constraint failed'), {
    code: 'P2002',
  });
}

function makeDb() {
  const state = {
    services: [] as ServiceRow[],
    exclusions: [] as ExclusionRow[],
    results: [] as string[],
    calls: [] as string[],
    weekdays: [...ROUTE_WEEKDAYS],
  };
  let sequence = 0;
  const withRelations = (row: ServiceRow) => ({
    ...row,
    result: null,
    crew: [],
    wasteTypes: [],
  });
  const occupiedBy = (stopId: string | null, date: Date, exceptId?: string) =>
    state.services.find(
      (service) =>
        service.id !== exceptId &&
        service.fixedRouteStopId === stopId &&
        sameDay(service.serviceDate, date),
    );

  const client = {
    $executeRaw: jest.fn(() => {
      state.calls.push('stop-lock');
      return 0;
    }),
    $queryRaw: jest.fn((query: { values: unknown[] }) => {
      state.calls.push('lock');
      const row = state.services.find(
        (service) => service.id === query.values[0],
      );
      return row ? [{ service_date: row.serviceDate, status: row.status }] : [];
    }),
    scheduledServiceResult: {
      count: jest.fn(
        ({ where }: { where: { scheduledServiceId: string } }) =>
          state.results.filter((id) => id === where.scheduledServiceId).length,
      ),
    },
    scheduledService: {
      findFirst: jest.fn(
        ({
          where,
        }: {
          where: {
            fixedRouteStopId: string;
            serviceDate: Date;
            id: { not: string };
          };
        }) => {
          const row = state.services.find(
            (service) =>
              service.fixedRouteStopId === where.fixedRouteStopId &&
              sameDay(service.serviceDate, where.serviceDate) &&
              service.id !== where.id.not,
          );
          return row ? { serviceNumber: row.serviceNumber } : null;
        },
      ),
      deleteMany: jest.fn(
        ({
          where,
        }: {
          where: { fixedRouteStopId: string; serviceDate: Date };
        }) => {
          state.calls.push('service-delete');
          state.services = state.services.filter(
            (service) =>
              service.fixedRouteStopId !== where.fixedRouteStopId ||
              !sameDay(service.serviceDate, where.serviceDate),
          );
        },
      ),
      findUnique: jest.fn(
        ({
          where,
        }: {
          where: {
            fixedRouteStopId_serviceDate: {
              fixedRouteStopId: string;
              serviceDate: Date;
            };
          };
        }) => {
          const key = where.fixedRouteStopId_serviceDate;
          const row = occupiedBy(key.fixedRouteStopId, key.serviceDate);
          return row ? withRelations(row) : null;
        },
      ),
      create: jest.fn(
        ({ data }: { data: Omit<ServiceRow, 'id' | 'status'> }) => {
          state.calls.push('create');
          if (occupiedBy(data.fixedRouteStopId, data.serviceDate)) {
            throw uniqueViolation();
          }
          const row: ServiceRow = {
            id: `ss-${++sequence}`,
            status: 'PROGRAMADO',
            ...data,
          };
          state.services.push(row);
          return withRelations(row);
        },
      ),
      updateMany: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: string; status: { in: string[] }; serviceDate?: Date };
          data: Partial<ServiceRow>;
        }) => {
          const row = state.services.find(
            (service) =>
              service.id === where.id &&
              where.status.in.includes(service.status) &&
              (!where.serviceDate ||
                sameDay(service.serviceDate, where.serviceDate)),
          );
          if (!row) return { count: 0 };
          if (
            data.serviceDate &&
            occupiedBy(row.fixedRouteStopId, data.serviceDate, row.id)
          ) {
            throw uniqueViolation();
          }
          Object.assign(row, data);
          return { count: 1 };
        },
      ),
      findUniqueOrThrow: jest.fn(({ where }: { where: { id: string } }) => {
        const row = state.services.find((service) => service.id === where.id);
        if (!row) throw new Error('not found');
        return withRelations(row);
      }),
    },
    routeExclusion: {
      findUnique: jest.fn(
        ({ where }: { where: { fixedRouteStopId_date: StopDate } }) =>
          state.exclusions.find(
            (exclusion) =>
              exclusion.fixedRouteStopId ===
                where.fixedRouteStopId_date.fixedRouteStopId &&
              sameDay(exclusion.date, where.fixedRouteStopId_date.date),
          ) ?? null,
      ),
      findFirst: jest.fn(
        ({ where }: { where: { rescheduledServiceId: string } }) =>
          [...state.exclusions]
            .filter(
              (exclusion) =>
                exclusion.rescheduledServiceId === where.rescheduledServiceId,
            )
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0] ??
          null,
      ),
      updateMany: jest.fn(
        ({
          where,
          data,
        }: {
          where: { rescheduledServiceId: string };
          data: { rescheduledServiceId: null };
        }) => {
          state.calls.push('unlink');
          for (const exclusion of state.exclusions) {
            if (exclusion.rescheduledServiceId === where.rescheduledServiceId) {
              exclusion.rescheduledServiceId = data.rescheduledServiceId;
            }
          }
        },
      ),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<ExclusionRow>;
        }) => {
          const row = state.exclusions.find(
            (exclusion) => exclusion.id === where.id,
          );
          if (!row) throw new Error('not found');
          Object.assign(row, data);
          return row;
        },
      ),
      delete: jest.fn(({ where }: { where: { id: string } }) => {
        state.calls.push('delete');
        state.exclusions = state.exclusions.filter(
          (exclusion) => exclusion.id !== where.id,
        );
      }),
      create: jest.fn(
        ({
          data,
        }: {
          data: StopDate & {
            organizationId: string;
            reason?: string | null;
            rescheduledServiceId?: string | null;
          };
        }) => {
          state.calls.push('exclusion-create');
          const row: ExclusionRow = {
            id: `ex-${++sequence}`,
            reason: null,
            rescheduledServiceId: null,
            createdAt: new Date(sequence),
            ...data,
          };
          state.exclusions.push(row);
          return row;
        },
      ),
      findMany: jest.fn(
        ({
          where,
        }: {
          where: { date?: Date; rescheduledServiceId?: { in: string[] } };
        }) =>
          state.exclusions
            .filter((exclusion) =>
              where.date
                ? sameDay(exclusion.date, where.date)
                : (where.rescheduledServiceId?.in ?? []).includes(
                    exclusion.rescheduledServiceId ?? '',
                  ),
            )
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      ),
    },
    fixedRoute: {
      count: jest.fn(
        ({
          where,
        }: {
          where: {
            organizationId: string;
            weekdays: { has: string };
            stops: { some: { id: string } };
          };
        }) =>
          where.organizationId === 'org-1' &&
          state.weekdays.includes(where.weekdays.has) &&
          where.stops.some.id === 'stop-1'
            ? 1
            : 0,
      ),
    },
  };

  const prisma = {
    ...client,
    $transaction: async (fn: (tx: typeof client) => Promise<unknown>) => {
      const snapshot = {
        services: state.services.map((service) => ({ ...service })),
        exclusions: state.exclusions.map((exclusion) => ({ ...exclusion })),
      };
      try {
        return await fn(client);
      } catch (error) {
        state.services = snapshot.services;
        state.exclusions = snapshot.exclusions;
        throw error;
      }
    },
  };

  const numbers = { next: jest.fn(() => `SVC-${++sequence}`) };
  const scheduledServices = new PrismaScheduledServiceRepository(
    prisma as never,
    numbers as never,
  );
  const routeExclusions = new PrismaRouteExclusionRepository(prisma as never);
  const fixedRoutes = {
    findActiveByWeekday: jest.fn((_org: string, weekday: string) =>
      state.weekdays.includes(weekday)
        ? [
            {
              id: 'route-1',
              vehicleId: 'v-1',
              driverId: 'd-1',
              stops: [{ id: 'stop-1', clientId: 'c-1', wasteTypes: [] }],
            },
          ]
        : [],
    ),
  };
  const routeSchedule = new RouteScheduleService(
    fixedRoutes as never,
    scheduledServices,
    routeExclusions,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  const materialize = (date: string) =>
    routeSchedule.materializeForDate('org-1', day(date));

  const move = (serviceId: string, to: string, fromDate?: Date) => {
    const current = state.services.find((service) => service.id === serviceId);
    if (!current) throw new Error('unknown service');
    return scheduledServices.updateService(
      serviceId,
      { serviceDate: day(to) },
      {
        organizationId: 'org-1',
        fixedRouteStopId: 'stop-1',
        fromDate: fromDate ?? current.serviceDate,
        toDate: day(to),
        reason: `Reprogramado al ${to}`,
      },
    );
  };

  const seedService = (date: string, id: string) => {
    state.services.push({
      id,
      organizationId: 'org-1',
      sourceType: 'FIXED_ROUTE',
      status: 'PROGRAMADO',
      fixedRouteId: 'route-1',
      fixedRouteStopId: 'stop-1',
      vehicleId: 'v-1',
      clientId: 'c-1',
      driverId: 'd-1',
      serviceDate: day(date),
      serviceNumber: `SVC-${id}`,
    });
  };

  const seedManualExclusion = (date: string) => {
    state.exclusions.push({
      id: `manual-${date}`,
      organizationId: 'org-1',
      fixedRouteStopId: 'stop-1',
      date: day(date),
      reason: 'Cliente cerrado',
      rescheduledServiceId: null,
      createdAt: new Date(0),
    });
  };

  const servicesOn = () =>
    state.services.map((service) => ({
      id: service.id,
      date: iso(service.serviceDate),
      serviceNumber: service.serviceNumber,
    }));

  const exclusionsOn = () =>
    state.exclusions.map((exclusion) => ({
      date: iso(exclusion.date),
      rescheduledServiceId: exclusion.rescheduledServiceId,
    }));

  return {
    client,
    state,
    scheduledServices,
    materialize,
    move,
    seedService,
    seedManualExclusion,
    servicesOn,
    exclusionsOn,
    routeExclusions,
  };
}

async function materializedMonday() {
  const db = makeDb();
  await db.materialize(MONDAY);
  const [service] = db.state.services;
  return { db, serviceId: service.id, serviceNumber: service.serviceNumber };
}

describe('PrismaScheduledServiceRepository fixed route reschedule', () => {
  it('locks the stop and then the service row before any other statement', async () => {
    const { db, serviceId } = await materializedMonday();
    db.state.calls.length = 0;

    await db.move(serviceId, TUESDAY);

    expect(db.state.calls.slice(0, 2)).toEqual(['stop-lock', 'lock']);
    expect(db.client.$queryRaw).toHaveBeenCalledTimes(1);
    expect(db.client.scheduledService.findFirst).toHaveBeenCalledTimes(1);
  });

  it('rejects a stale origin date without touching exclusions', async () => {
    const { db, serviceId } = await materializedMonday();
    db.client.scheduledService.findFirst.mockClear();
    db.state.calls.length = 0;

    await expect(
      db.move(serviceId, THURSDAY, day(TUESDAY)),
    ).rejects.toBeInstanceOf(ScheduledServiceStaleError);

    expect(db.state.calls).toEqual(['stop-lock', 'lock']);
    expect(db.client.scheduledService.findFirst).not.toHaveBeenCalled();
    expect(db.client.scheduledService.updateMany).not.toHaveBeenCalled();
    expect(db.servicesOn()[0]).toMatchObject({ date: MONDAY });
    expect(db.exclusionsOn()).toEqual([]);
  });

  it('rejects a service that already has a collection result without writes', async () => {
    const { db, serviceId } = await materializedMonday();
    db.state.results.push(serviceId);
    db.state.calls.length = 0;

    await expect(db.move(serviceId, TUESDAY)).rejects.toBeInstanceOf(
      ScheduledServiceHasResultError,
    );

    expect(db.state.calls).toEqual(['stop-lock', 'lock']);
    expect(db.client.scheduledService.updateMany).not.toHaveBeenCalled();
    expect(db.servicesOn()[0]).toMatchObject({ date: MONDAY });
    expect(db.exclusionsOn()).toEqual([]);
  });

  it('filters the update by the original service date', async () => {
    const { db, serviceId } = await materializedMonday();

    await db.move(serviceId, TUESDAY);

    const [call] = db.client.scheduledService.updateMany.mock.calls;
    expect(call[0].where.serviceDate).toEqual(day(MONDAY));
  });

  it('moves the same row to a day without route and excludes the original day', async () => {
    const { db, serviceId, serviceNumber } = await materializedMonday();

    await db.move(serviceId, TUESDAY);

    expect(db.servicesOn()).toEqual([
      { id: serviceId, date: TUESDAY, serviceNumber },
    ]);
    expect(db.state.exclusions).toEqual([
      expect.objectContaining({
        fixedRouteStopId: 'stop-1',
        date: day(MONDAY),
        reason: `Reprogramado al ${TUESDAY}`,
        rescheduledServiceId: serviceId,
      }),
    ]);
  });

  it('does not regenerate the original day when the week is materialized again', async () => {
    const { db, serviceId } = await materializedMonday();
    await db.move(serviceId, TUESDAY);

    await db.materialize(MONDAY);
    await db.materialize(TUESDAY);

    expect(db.servicesOn()).toHaveLength(1);
    expect(db.servicesOn()[0]).toMatchObject({ id: serviceId, date: TUESDAY });
  });

  it('exposes the original date as the rescheduled origin', async () => {
    const { db, serviceId } = await materializedMonday();
    await db.move(serviceId, TUESDAY);

    const origins = await db.routeExclusions.findRescheduledOrigins([
      serviceId,
    ]);

    expect(origins.get(serviceId)).toEqual(day(MONDAY));
  });

  it('rejects a day the route serves for the same stop and changes nothing', async () => {
    const { db, serviceId } = await materializedMonday();

    await expect(db.move(serviceId, WEDNESDAY)).rejects.toBeInstanceOf(
      FixedRouteRescheduleConflictError,
    );

    expect(db.servicesOn()[0]).toMatchObject({ date: MONDAY });
    expect(db.exclusionsOn()).toEqual([]);
  });

  it('rejects a day where the stop already has a service and changes nothing', async () => {
    const { db, serviceId } = await materializedMonday();
    db.seedService(THURSDAY, 'other');

    await expect(db.move(serviceId, THURSDAY)).rejects.toBeInstanceOf(
      FixedRouteStopOccupiedError,
    );

    expect(db.servicesOn().map((service) => service.date)).toEqual([
      MONDAY,
      THURSDAY,
    ]);
    expect(db.exclusionsOn()).toEqual([]);
  });

  it('moving back to the original day removes the automatic exclusion without duplicates', async () => {
    const { db, serviceId } = await materializedMonday();
    await db.move(serviceId, TUESDAY);

    await db.move(serviceId, MONDAY);
    await db.materialize(MONDAY);

    expect(db.servicesOn()).toEqual([
      expect.objectContaining({ id: serviceId, date: MONDAY }),
    ]);
    expect(db.exclusionsOn()).toEqual([]);
    expect(
      (await db.routeExclusions.findRescheduledOrigins([serviceId])).size,
    ).toBe(0);
  });

  it('chained moves keep the original exclusion and skip days the route does not serve', async () => {
    const { db, serviceId } = await materializedMonday();
    await db.move(serviceId, TUESDAY);

    await db.move(serviceId, THURSDAY);

    expect(db.servicesOn()[0]).toMatchObject({ date: THURSDAY });
    expect(db.exclusionsOn()).toEqual([
      { date: MONDAY, rescheduledServiceId: serviceId },
    ]);
  });

  it('allows a route day excluded manually and keeps that exclusion', async () => {
    const { db, serviceId } = await materializedMonday();
    db.seedManualExclusion(WEDNESDAY);

    await db.move(serviceId, WEDNESDAY);
    await db.materialize(WEDNESDAY);

    expect(db.servicesOn()).toEqual([
      expect.objectContaining({ id: serviceId, date: WEDNESDAY }),
    ]);
    expect(db.exclusionsOn()).toEqual(
      expect.arrayContaining([
        { date: WEDNESDAY, rescheduledServiceId: null },
        { date: MONDAY, rescheduledServiceId: serviceId },
      ]),
    );
  });

  it('does not duplicate a manual exclusion already present on the original day', async () => {
    const { db, serviceId } = await materializedMonday();
    db.seedManualExclusion(MONDAY);

    await db.move(serviceId, TUESDAY);

    expect(db.exclusionsOn()).toEqual([
      { date: MONDAY, rescheduledServiceId: null },
    ]);
  });

  it('maps a concurrent unique violation to a reschedule conflict and rolls back', async () => {
    const { db, serviceId } = await materializedMonday();
    db.seedService(THURSDAY, 'other');
    db.client.scheduledService.findFirst.mockReturnValueOnce(null);

    await expect(db.move(serviceId, THURSDAY)).rejects.toBeInstanceOf(
      FixedRouteRescheduleConflictError,
    );

    expect(db.servicesOn()[0]).toMatchObject({ id: serviceId, date: MONDAY });
    expect(db.exclusionsOn()).toEqual([]);
  });

  it('aborts without changes when the service stopped being editable', async () => {
    const { db, serviceId } = await materializedMonday();
    db.state.services[0].status = 'EN_RUTA';

    await expect(db.move(serviceId, TUESDAY)).rejects.toBeInstanceOf(
      ScheduledServiceLockedError,
    );

    expect(db.servicesOn()[0]).toMatchObject({ date: MONDAY });
    expect(db.exclusionsOn()).toEqual([]);
  });
  it('does not create the service when an exclusion appears between the prefilter and the upsert', async () => {
    const db = makeDb();
    db.seedManualExclusion(MONDAY);
    jest
      .spyOn(db.routeExclusions, 'findExcludedStopIds')
      .mockResolvedValueOnce([]);

    await db.materialize(MONDAY);

    expect(db.state.calls).toEqual(['stop-lock']);
    expect(db.client.scheduledService.create).not.toHaveBeenCalled();
    expect(db.servicesOn()).toEqual([]);
  });

  it('moving back to the original day after a chain unlinks the other automatic exclusions', async () => {
    const { db, serviceId } = await materializedMonday();
    await db.move(serviceId, TUESDAY);
    db.state.weekdays.push('Mar');
    await db.move(serviceId, THURSDAY);
    expect(db.exclusionsOn()).toEqual([
      { date: MONDAY, rescheduledServiceId: serviceId },
      { date: TUESDAY, rescheduledServiceId: serviceId },
    ]);

    await db.move(serviceId, MONDAY);
    await db.materialize(TUESDAY);

    expect(db.servicesOn()).toEqual([
      expect.objectContaining({ id: serviceId, date: MONDAY }),
    ]);
    expect(db.exclusionsOn()).toEqual([
      { date: TUESDAY, rescheduledServiceId: null },
    ]);
    expect(
      (await db.routeExclusions.findRescheduledOrigins([serviceId])).size,
    ).toBe(0);
  });

  it('moving to a later automatic exclusion removes only that one', async () => {
    const { db, serviceId } = await materializedMonday();
    await db.move(serviceId, TUESDAY);
    db.state.weekdays.push('Mar');
    await db.move(serviceId, THURSDAY);

    await db.move(serviceId, TUESDAY);

    expect(db.servicesOn()[0]).toMatchObject({ date: TUESDAY });
    expect(db.exclusionsOn()).toEqual([
      { date: MONDAY, rescheduledServiceId: serviceId },
    ]);
    expect(db.client.routeExclusion.updateMany).not.toHaveBeenCalled();
    expect(
      (await db.routeExclusions.findRescheduledOrigins([serviceId])).get(
        serviceId,
      ),
    ).toEqual(day(MONDAY));
  });

  it('moves an overdue service and keeps its past day from being regenerated', async () => {
    const db = makeDb();
    db.seedService(MONDAY, 'late');

    await db.move('late', TUESDAY);
    await db.materialize(MONDAY);

    expect(db.servicesOn()).toEqual([
      { id: 'late', date: TUESDAY, serviceNumber: 'SVC-late' },
    ]);
    expect(db.exclusionsOn()).toEqual([
      { date: MONDAY, rescheduledServiceId: 'late' },
    ]);
  });

  it('absorbs a moved service when the route starts serving the new day', async () => {
    const { db, serviceId, serviceNumber } = await materializedMonday();
    await db.move(serviceId, TUESDAY);
    db.state.weekdays.push('Mar');
    db.client.scheduledService.create.mockClear();
    db.client.scheduledService.updateMany.mockClear();

    await db.materialize(TUESDAY);

    expect(db.client.scheduledService.create).not.toHaveBeenCalled();
    expect(db.client.scheduledService.updateMany).not.toHaveBeenCalled();
    expect(db.servicesOn()).toEqual([
      { id: serviceId, date: TUESDAY, serviceNumber },
    ]);
  });
  it('rejects a day held by another moved service with the occupant number', async () => {
    const { db, serviceId } = await materializedMonday();
    await db.move(serviceId, TUESDAY);
    db.seedService(THURSDAY, 'b');
    await db.move('b', MONDAY);

    const error = await db.move(serviceId, MONDAY).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(FixedRouteStopOccupiedError);
    expect((error as FixedRouteStopOccupiedError).serviceNumber).toBe('SVC-b');
    expect(db.servicesOn().map((service) => service.date)).toEqual([
      TUESDAY,
      MONDAY,
    ]);
  });

  it('turns the automatic exclusion of another service into a manual one when excluding on that day', async () => {
    const { db, serviceId } = await materializedMonday();
    await db.move(serviceId, TUESDAY);
    db.seedService(THURSDAY, 'b');
    await db.move('b', MONDAY);

    await db.scheduledServices.excludeStopOnDate({
      organizationId: 'org-1',
      fixedRouteStopId: 'stop-1',
      date: day(MONDAY),
      reason: 'Cliente cerrado',
    });

    expect(db.servicesOn()).toEqual([
      expect.objectContaining({ id: serviceId, date: TUESDAY }),
    ]);
    expect(db.state.exclusions).toEqual([
      expect.objectContaining({
        date: day(MONDAY),
        reason: 'Cliente cerrado',
        rescheduledServiceId: null,
      }),
    ]);
    expect(
      (await db.routeExclusions.findRescheduledOrigins([serviceId])).size,
    ).toBe(0);

    await db.move(serviceId, MONDAY);
    await db.materialize(MONDAY);

    expect(db.servicesOn()).toEqual([
      expect.objectContaining({ id: serviceId, date: MONDAY }),
    ]);
    expect(db.exclusionsOn()).toEqual([
      { date: MONDAY, rescheduledServiceId: null },
    ]);
  });

  it('keeps the current reason when the exclusion is turned manual without a reason', async () => {
    const { db, serviceId } = await materializedMonday();
    await db.move(serviceId, TUESDAY);
    db.seedService(THURSDAY, 'b');
    await db.move('b', MONDAY);

    await db.scheduledServices.excludeStopOnDate({
      organizationId: 'org-1',
      fixedRouteStopId: 'stop-1',
      date: day(MONDAY),
    });

    expect(db.state.exclusions[0]).toMatchObject({
      reason: `Reprogramado al ${TUESDAY}`,
      rescheduledServiceId: null,
    });
  });
});
