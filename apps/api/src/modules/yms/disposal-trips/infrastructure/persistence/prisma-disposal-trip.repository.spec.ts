import { DisposalTripConflictError } from '../../domain/ports/disposal-trip.repository.port';
import { PrismaDisposalTripRepository } from './prisma-disposal-trip.repository';

function containing<T extends object>(value: T): T {
  return expect.objectContaining(value) as T;
}

const TODAY = new Date('2026-09-28T00:00:00.000Z');
const YESTERDAY = new Date('2026-09-27T00:00:00.000Z');
const OPEN = ['PENDIENTE_INGRESO', 'EN_PLANTA'];
const UUID = '0190a000-0000-7000-8000-00000000000a';

function tripRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'trip-1',
    organizationId: 'org-1',
    vehicleId: 'veh-1',
    plate: 'ABC123',
    driverId: null,
    serviceDate: TODAY,
    tripNumber: 1,
    ticketNumber: null,
    status: 'PENDIENTE_INGRESO',
    entryScaleId: null,
    entryWeight: null,
    entryAt: null,
    entryByMemberId: null,
    exitScaleId: null,
    exitWeight: null,
    exitAt: null,
    exitByMemberId: null,
    netWeight: null,
    tareWeight: null,
    netWeightMethod: null,
    observations: null,
    servedRequestsCount: 0,
    dateReviewNeeded: false,
    createdAt: TODAY,
    updatedAt: TODAY,
    entries: [],
    ...overrides,
  };
}

function makePrisma() {
  const weighing = {
    findFirst: jest.fn(),
    findMany: jest.fn().mockResolvedValue([]),
    create: jest
      .fn()
      .mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve(tripRow(data)),
      ),
    update: jest
      .fn()
      .mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve(tripRow(data)),
      ),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    groupBy: jest.fn().mockResolvedValue([]),
    findUniqueOrThrow: jest.fn().mockResolvedValue(tripRow()),
  };
  const tripStop = {
    count: jest.fn().mockResolvedValue(1),
    updateMany: jest.fn().mockResolvedValue({ count: 2 }),
    findMany: jest.fn().mockResolvedValue([]),
    groupBy: jest.fn().mockResolvedValue([]),
  };
  const weighingEntry = {
    createManyAndReturn: jest.fn().mockResolvedValue([
      { id: 'e-1', scheduledServiceId: 'ss-1', wasteTypeId: 'wt-1' },
      { id: 'e-2', scheduledServiceId: 'ss-2', wasteTypeId: 'wt-2' },
    ]),
    update: jest.fn().mockResolvedValue({}),
  };
  const weighingEntryWaste = {
    createMany: jest.fn().mockResolvedValue({ count: 2 }),
  };
  // Consecutivo de tiquetes: tabla genérica sequence_counters (scope WEIGHING_TICKET).
  const disposalTripTicketCounter = {
    upsert: jest.fn().mockResolvedValue({ lastValue: 7 }),
  };
  const vehicle = {
    findFirst: jest.fn().mockResolvedValue(null),
    updateMany: jest.fn().mockResolvedValue({ count: 0 }),
  };
  const parameter = { findMany: jest.fn().mockResolvedValue([]) };
  const itemType = { findMany: jest.fn().mockResolvedValue([]) };
  const location = { findMany: jest.fn().mockResolvedValue([]) };
  const scale = { findFirst: jest.fn().mockResolvedValue(null) };
  const tx = {
    vehicle,
    weighing,
    tripStop,
    weighingEntry,
    weighingEntryWaste,
    sequenceCounter: disposalTripTicketCounter,
  };
  const prisma = {
    ...tx,
    parameter,
    itemType,
    location,
    scale,
    $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const repository = new PrismaDisposalTripRepository(prisma as never);
  return {
    repository,
    weighing,
    tripStop,
    weighingEntry,
    weighingEntryWaste,
    disposalTripTicketCounter,
    vehicle,
    parameter,
    itemType,
    location,
    scale,
  };
}

const takeInput = {
  organizationId: 'org-1',
  vehicleId: 'veh-1',
  plate: 'ABC123',
  serviceDate: TODAY,
  driverId: 'drv-1',
};

const entryInput = {
  tripId: 'trip-1',
  organizationId: 'org-1',
  serviceIds: ['ss-1', 'ss-2'],
  scaleId: 'scale-1',
  weight: 12000,
  entryAt: TODAY,
  memberId: 'member-1',
  observations: null,
  servedRequestsCount: 2,
  tareWeight: null,
  netWeight: null,
  netWeightMethod: 'ENTRADA_SALIDA' as const,
  finalizeWithoutUnload: false,
  entries: [
    {
      scheduledServiceId: 'ss-1',
      clientId: 'client-1',
      generatorId: 'gen-1',
      generatorName: 'Generador',
      generatorDocument: null,
      wasteTypeId: 'wt-1',
      originId: 'origin-1',
      originAddress: null,
      treatmentId: 'treat-1',
      disposalSiteId: 'site-1',
      manifestNumber: 'MAN-1',
      declaredKg: 4000,
      declaredKgSource: 'CONDUCTOR' as const,
    },
    {
      scheduledServiceId: 'ss-2',
      clientId: null,
      generatorId: null,
      generatorName: 'Otro generador',
      generatorDocument: null,
      wasteTypeId: 'wt-2',
      originId: 'origin-1',
      originAddress: null,
      treatmentId: 'treat-2',
      disposalSiteId: 'site-2',
      manifestNumber: null,
      declaredKg: 2500,
      declaredKgSource: 'BASCULA' as const,
    },
  ],
};

describe('PrismaDisposalTripRepository', () => {
  describe('findMany', () => {
    const EXITED_FROM = new Date('2026-09-28T05:00:00.000Z');
    const EXITED_TO = new Date('2026-09-29T05:00:00.000Z');

    it('also matches the trips finalized within the exit range', async () => {
      const { repository, weighing } = makePrisma();

      await repository.findMany({
        organizationId: 'org-1',
        serviceDate: TODAY,
        includeOpen: true,
        exitedFrom: EXITED_FROM,
        exitedTo: EXITED_TO,
      });

      expect(weighing.findMany).toHaveBeenCalledWith(
        containing({
          where: containing({
            OR: [
              { serviceDate: TODAY },
              { status: { in: OPEN } },
              {
                status: 'FINALIZADO',
                exitAt: { gte: EXITED_FROM, lt: EXITED_TO },
              },
            ],
          }),
        }),
      );
    });

    it('does not add the exit branch without a range', async () => {
      const { repository, weighing } = makePrisma();

      await repository.findMany({
        organizationId: 'org-1',
        serviceDate: YESTERDAY,
        includeOpen: false,
      });

      expect(weighing.findMany).toHaveBeenCalledWith(
        containing({
          where: containing({ OR: [{ serviceDate: YESTERDAY }] }),
        }),
      );
    });

    it('keeps restricting by the requested status', async () => {
      const { repository, weighing } = makePrisma();

      await repository.findMany({
        organizationId: 'org-1',
        serviceDate: TODAY,
        includeOpen: true,
        exitedFrom: EXITED_FROM,
        exitedTo: EXITED_TO,
        status: 'FINALIZADO',
      });

      expect(weighing.findMany).toHaveBeenCalledWith(
        containing({ where: containing({ status: 'FINALIZADO' }) }),
      );
    });
  });

  describe('findVehicle', () => {
    it('reads the vehicle of the organization with its weighing flag', async () => {
      const { repository, vehicle } = makePrisma();
      const row = {
        id: UUID,
        plate: 'ABC123',
        name: null,
        requiresExitWeighing: true,
        tareWeight: null,
      };
      vehicle.findFirst.mockResolvedValue(row);

      await expect(repository.findVehicle('org-1', UUID)).resolves.toEqual(row);
      expect(vehicle.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: UUID, organizationId: 'org-1', deletedAt: null },
        }),
      );
    });

    it('returns null for an id that is not a uuid', async () => {
      const { repository, vehicle } = makePrisma();

      await expect(
        repository.findVehicle('org-1', 'veh-1'),
      ).resolves.toBeNull();
      expect(vehicle.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('findScale', () => {
    it('selects the scale of the organization without a disposal site', async () => {
      const { repository, scale } = makePrisma();
      scale.findFirst.mockResolvedValue({
        id: UUID,
        maxCapacity: 40000,
        active: true,
      });

      await expect(repository.findScale('org-1', UUID)).resolves.toEqual({
        id: UUID,
        maxCapacity: 40000,
        active: true,
      });
      expect(scale.findFirst).toHaveBeenCalledWith({
        where: { id: UUID, organizationId: 'org-1', deletedAt: null },
        select: { id: true, maxCapacity: true, active: true },
      });
    });

    it('returns null for an id that is not a uuid', async () => {
      const { repository, scale } = makePrisma();

      await expect(
        repository.findScale('org-1', 'scale-1'),
      ).resolves.toBeNull();
      expect(scale.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('findDisposalSites', () => {
    it('resolves the code and name of the distinct sites in one query', async () => {
      const { repository, location } = makePrisma();
      const other = '0190a000-0000-7000-8000-00000000000b';
      location.findMany.mockResolvedValue([
        { id: UUID, code: 'CEL-A', name: 'Celda A' },
        { id: other, code: 'CEL-B', name: 'Celda B' },
      ]);

      await expect(
        repository.findDisposalSites('org-1', [UUID, other, UUID, 'no-uuid']),
      ).resolves.toEqual({
        [UUID]: { id: UUID, code: 'CEL-A', name: 'Celda A' },
        [other]: { id: other, code: 'CEL-B', name: 'Celda B' },
      });
      expect(location.findMany).toHaveBeenCalledTimes(1);
      expect(location.findMany).toHaveBeenCalledWith({
        where: { organizationId: 'org-1', id: { in: [UUID, other] } },
        select: { id: true, code: true, name: true },
      });
    });

    it('skips the query when there are no valid ids', async () => {
      const { repository, location } = makePrisma();

      await expect(repository.findDisposalSites('org-1', [])).resolves.toEqual(
        {},
      );
      expect(location.findMany).not.toHaveBeenCalled();
    });
  });

  describe('findHazardousWasteTypeIds', () => {
    it('marks as hazardous the waste types with the flag or a RESPEL code', async () => {
      const { repository, itemType } = makePrisma();
      const other = '0190a000-0000-7000-8000-00000000000b';
      const third = '0190a000-0000-7000-8000-00000000000c';
      itemType.findMany.mockResolvedValue([
        {
          id: UUID,
          wasteProfile: { respelCode: null, hazardous: true, ordinary: false },
        },
        {
          id: other,
          wasteProfile: {
            respelCode: 'RH1',
            hazardous: false,
            ordinary: false,
          },
        },
        { id: third, wasteProfile: null },
      ]);

      await expect(
        repository.findHazardousWasteTypeIds('org-1', [UUID, other, third]),
      ).resolves.toEqual([UUID, other]);
    });
  });

  describe('findVehiclesAwaitingTrip', () => {
    it('returns the vehicles with pending services and no open trip', async () => {
      const { repository, tripStop, weighing } = makePrisma();
      tripStop.groupBy.mockResolvedValue([
        { organizationId: 'org-1', vehicleId: 'veh-1', serviceDate: TODAY },
        { organizationId: 'org-1', vehicleId: 'veh-2', serviceDate: TODAY },
      ]);
      weighing.findMany.mockResolvedValue([
        { organizationId: 'org-1', vehicleId: 'veh-1' },
      ]);

      await expect(repository.findVehiclesAwaitingTrip()).resolves.toEqual([
        { organizationId: 'org-1', vehicleId: 'veh-2', serviceDate: TODAY },
      ]);
    });
  });

  describe('takeOpenTrip', () => {
    it('creates the first trip of the day when there are pending services', async () => {
      const { repository, weighing } = makePrisma();
      weighing.findFirst.mockResolvedValue(null);

      const trip = await repository.takeOpenTrip(takeInput);

      expect(weighing.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: containing({
            vehicleId: 'veh-1',
            serviceDate: TODAY,
            tripNumber: 1,
            status: 'PENDIENTE_INGRESO',
          }),
        }),
      );
      expect(trip?.tripNumber).toBe(1);
    });

    it('numbers a new trip after a finished one of the same day', async () => {
      const { repository, weighing } = makePrisma();
      weighing.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ tripNumber: 1 });

      const trip = await repository.takeOpenTrip(takeInput);

      expect(weighing.findFirst).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: {
            organizationId: 'org-1',
            vehicleId: 'veh-1',
            status: { in: OPEN },
          },
        }),
      );
      expect(trip?.tripNumber).toBe(2);
    });

    it('reuses the open trip of the vehicle', async () => {
      const { repository, weighing } = makePrisma();
      weighing.findFirst.mockResolvedValue(
        tripRow({ status: 'EN_PLANTA', entryWeight: null }),
      );

      const trip = await repository.takeOpenTrip(takeInput);

      expect(trip?.status).toBe('EN_PLANTA');
      expect(weighing.create).not.toHaveBeenCalled();
      expect(weighing.update).not.toHaveBeenCalled();
    });

    it('refreshes the driver of a pending trip when the pending services change', async () => {
      const { repository, weighing } = makePrisma();
      weighing.findFirst.mockResolvedValue(tripRow({ driverId: 'drv-9' }));

      await repository.takeOpenTrip(takeInput);

      expect(weighing.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'trip-1' },
          data: { driverId: 'drv-1' },
        }),
      );
    });

    it('moves a stale placeholder trip to today when today has pending services', async () => {
      const { repository, weighing } = makePrisma();
      weighing.findFirst
        .mockResolvedValueOnce(tripRow({ serviceDate: YESTERDAY }))
        .mockResolvedValueOnce(null);

      const trip = await repository.takeOpenTrip(takeInput);

      expect(weighing.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'trip-1' },
          data: containing({ serviceDate: TODAY, tripNumber: 1 }),
        }),
      );
      expect(trip?.serviceDate).toEqual(TODAY);
    });

    it('returns null when the vehicle has neither an open trip nor pending services', async () => {
      const { repository, weighing, tripStop } = makePrisma();
      weighing.findFirst.mockResolvedValue(null);
      tripStop.count.mockResolvedValue(0);

      await expect(repository.takeOpenTrip(takeInput)).resolves.toBeNull();
      expect(weighing.create).not.toHaveBeenCalled();
    });

    it('returns the trip created by a concurrent lookup on a unique violation', async () => {
      const { repository, weighing } = makePrisma();
      weighing.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(tripRow({ id: 'trip-concurrent' }));
      weighing.create.mockRejectedValue({ code: 'P2002' });

      const trip = await repository.takeOpenTrip(takeInput);

      expect(trip?.id).toBe('trip-concurrent');
    });
  });

  describe('registerEntry', () => {
    it('assigns the next ticket number of the organization', async () => {
      const { repository, weighing, disposalTripTicketCounter } = makePrisma();

      await repository.registerEntry(entryInput);

      expect(disposalTripTicketCounter.upsert).toHaveBeenCalledWith(
        containing({
          where: {
            organizationId_scope_scopeKey: {
              organizationId: 'org-1',
              scope: 'WEIGHING_TICKET',
              scopeKey: '',
            },
          },
          create: {
            organizationId: 'org-1',
            scope: 'WEIGHING_TICKET',
            lastValue: 1,
          },
          update: { lastValue: { increment: 1 } },
        }),
      );
      expect(weighing.updateMany).toHaveBeenCalledWith(
        containing({ data: containing({ ticketNumber: 7 }) }),
      );
    });

    it('moves the trip to EN_PLANTA, the services to EJECUTADO and stores the entries', async () => {
      const { repository, weighing, tripStop, weighingEntry } = makePrisma();

      await repository.registerEntry(entryInput);

      expect(weighing.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'trip-1',
          organizationId: 'org-1',
          status: 'PENDIENTE_INGRESO',
        },
        data: containing({
          status: 'EN_PLANTA',
          entryScaleId: 'scale-1',
          entryWeight: 12000,
          entryByMemberId: 'member-1',
        }),
      });
      const update = (weighing.updateMany.mock.calls as unknown[][])[0][0] as {
        data: object;
      };
      expect(update.data).not.toHaveProperty('disposalSiteId');
      expect(tripStop.updateMany).toHaveBeenCalledWith({
        where: {
          id: { in: ['ss-1', 'ss-2'] },
          organizationId: 'org-1',
          status: 'PENDIENTE_INGRESO',
        },
        data: { status: 'EJECUTADO' },
      });
      expect(weighingEntry.createManyAndReturn).toHaveBeenCalled();
    });

    it('persists the disposal site of each entry', async () => {
      const { repository, weighingEntryWaste } = makePrisma();

      await repository.registerEntry(entryInput);

      const data = (
        weighingEntryWaste.createMany.mock.calls as unknown[][]
      )[0][0] as {
        data: { weighingEntryId: string; disposalSiteId: string }[];
      };
      expect(data.data.map((row) => row.disposalSiteId)).toEqual([
        'site-1',
        'site-2',
      ]);
      expect(data.data.map((row) => row.weighingEntryId)).toEqual([
        'e-1',
        'e-2',
      ]);
    });

    it('maps the disposal site of each stored entry onto the domain trip', async () => {
      const { repository, weighing } = makePrisma();
      weighing.findUniqueOrThrow.mockResolvedValue(
        tripRow({
          status: 'EN_PLANTA',
          entries: [
            {
              id: 'e-1',
              organizationId: 'org-1',
              tripId: 'trip-1',
              scheduledServiceId: 'ss-1',
              clientId: null,
              wasteTypeId: 'wt-1',
              originAddress: null,
              wasteProfile: {
                generatorId: null,
                generatorName: 'Generador',
                generatorDocument: null,
                originId: 'origin-1',
                treatmentId: 'treat-1',
                disposalSiteId: 'site-1',
                manifestNumber: null,
              },
              createdAt: TODAY,
            },
          ],
        }),
      );

      const trip = await repository.registerEntry(entryInput);

      expect(trip.entries[0].disposalSiteId).toBe('site-1');
      expect(trip).not.toHaveProperty('disposalSiteId');
    });

    it('throws a conflict when another operator already moved the trip', async () => {
      const { repository, weighing, tripStop } = makePrisma();
      weighing.updateMany.mockResolvedValue({ count: 0 });

      await expect(repository.registerEntry(entryInput)).rejects.toBeInstanceOf(
        DisposalTripConflictError,
      );
      expect(tripStop.updateMany).not.toHaveBeenCalled();
    });

    it('throws a conflict when a service is no longer pending', async () => {
      const { repository, tripStop, weighingEntry } = makePrisma();
      tripStop.updateMany.mockResolvedValue({ count: 1 });

      await expect(repository.registerEntry(entryInput)).rejects.toBeInstanceOf(
        DisposalTripConflictError,
      );
      expect(weighingEntry.createManyAndReturn).not.toHaveBeenCalled();
    });

    it('translates a duplicated entry into a conflict', async () => {
      const { repository, weighingEntry } = makePrisma();
      weighingEntry.createManyAndReturn.mockRejectedValue({ code: 'P2002' });

      await expect(repository.registerEntry(entryInput)).rejects.toBeInstanceOf(
        DisposalTripConflictError,
      );
    });
  });

  describe('registerExit', () => {
    it('only finishes trips that are in the plant', async () => {
      const { repository, weighing } = makePrisma();
      weighing.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        repository.registerExit({
          tripId: 'trip-1',
          vehicleId: 'vehicle-1',
          organizationId: 'org-1',
          scaleId: 'scale-1',
          weight: 8000,
          netWeight: 4000,
          exitAt: TODAY,
          dateReviewNeeded: false,
          memberId: null,
          observations: null,
          autoUnload: false,
        }),
      ).rejects.toBeInstanceOf(DisposalTripConflictError);
      expect(weighing.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'trip-1',
            organizationId: 'org-1',
            status: 'EN_PLANTA',
            unloadedAt: { not: null },
          },
          data: containing({
            status: 'FINALIZADO',
            netWeight: 4000,
          }),
        }),
      );
    });

    it('splits the net weight between the entries proportionally to the declared kg', async () => {
      const { repository, weighing, weighingEntry } = makePrisma();
      weighing.findUniqueOrThrow
        .mockResolvedValueOnce({
          netWeight: 4500,
          entries: [
            { id: 'e-a', declaredKg: 2000 },
            { id: 'e-b', declaredKg: 3000 },
          ],
        })
        .mockResolvedValueOnce(tripRow());

      await repository.registerExit({
        tripId: 'trip-1',
        vehicleId: 'vehicle-1',
        organizationId: 'org-1',
        scaleId: 'scale-1',
        weight: 8000,
        netWeight: 4500,
        exitAt: TODAY,
        dateReviewNeeded: false,
        memberId: null,
        observations: null,
        autoUnload: false,
      });

      expect(weighingEntry.update).toHaveBeenCalledWith({
        where: { id: 'e-a' },
        data: { allocatedNetWeight: 1800 },
      });
      expect(weighingEntry.update).toHaveBeenCalledWith({
        where: { id: 'e-b' },
        data: { allocatedNetWeight: 2700 },
      });
    });

    it('skips the split for trips registered without declared kg', async () => {
      const { repository, weighing, weighingEntry } = makePrisma();
      weighing.findUniqueOrThrow
        .mockResolvedValueOnce({
          netWeight: 4500,
          entries: [{ id: 'e-a', declaredKg: null }],
        })
        .mockResolvedValueOnce(tripRow());

      await repository.registerExit({
        tripId: 'trip-1',
        vehicleId: 'vehicle-1',
        organizationId: 'org-1',
        scaleId: 'scale-1',
        weight: 8000,
        netWeight: 4500,
        exitAt: TODAY,
        dateReviewNeeded: false,
        memberId: null,
        observations: null,
        autoUnload: false,
      });

      expect(weighingEntry.update).not.toHaveBeenCalled();
    });
  });

  describe('confirmUnload', () => {
    const unloadInput = {
      tripId: 'trip-1',
      organizationId: 'org-1',
      unloadedAt: TODAY,
      source: 'BASCULA' as const,
      driverId: null,
      memberId: 'member-1',
      lat: null,
      lng: null,
    };

    it('splits the net weight when the unload finalizes a tare trip', async () => {
      const { repository, weighing, weighingEntry } = makePrisma();
      weighing.findUniqueOrThrow
        .mockResolvedValueOnce({
          netWeight: 6000,
          entries: [{ id: 'e-a', declaredKg: 5000 }],
        })
        .mockResolvedValueOnce(tripRow());

      await repository.confirmUnload({ ...unloadInput, finalize: true });

      expect(weighingEntry.update).toHaveBeenCalledWith({
        where: { id: 'e-a' },
        data: { allocatedNetWeight: 6000 },
      });
    });

    it('does not split while the trip still waits for the exit weighing', async () => {
      const { repository, weighingEntry } = makePrisma();

      await repository.confirmUnload({ ...unloadInput, finalize: false });

      expect(weighingEntry.update).not.toHaveBeenCalled();
    });

    it('returns null when the unload was already confirmed', async () => {
      const { repository, weighing, weighingEntry } = makePrisma();
      weighing.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        repository.confirmUnload({ ...unloadInput, finalize: true }),
      ).resolves.toBeNull();
      expect(weighingEntry.update).not.toHaveBeenCalled();
    });
  });

  describe('ensureTicketNumber', () => {
    it('keeps the number a trip already has', async () => {
      const { repository, weighing, disposalTripTicketCounter } = makePrisma();
      weighing.findFirst.mockResolvedValue({ ticketNumber: 3 });

      await expect(
        repository.ensureTicketNumber('org-1', 'trip-1'),
      ).resolves.toBe(3);
      expect(disposalTripTicketCounter.upsert).not.toHaveBeenCalled();
    });

    it('assigns the next number to a trip that has none', async () => {
      const { repository, weighing, disposalTripTicketCounter } = makePrisma();
      weighing.findFirst.mockResolvedValue({ ticketNumber: null });

      await expect(
        repository.ensureTicketNumber('org-1', 'trip-1'),
      ).resolves.toBe(7);
      expect(disposalTripTicketCounter.upsert).toHaveBeenCalled();
      expect(weighing.updateMany).toHaveBeenCalledWith({
        where: { id: 'trip-1', organizationId: 'org-1', ticketNumber: null },
        data: { ticketNumber: 7 },
      });
    });

    it('rejects a trip from another organization', async () => {
      const { repository, weighing } = makePrisma();
      weighing.findFirst.mockResolvedValue(null);

      await expect(
        repository.ensureTicketNumber('org-1', 'trip-x'),
      ).rejects.toBeInstanceOf(DisposalTripConflictError);
    });

    it('fails when another request assigned the number first', async () => {
      const { repository, weighing } = makePrisma();
      weighing.findFirst.mockResolvedValue({ ticketNumber: null });
      weighing.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        repository.ensureTicketNumber('org-1', 'trip-1'),
      ).rejects.toBeInstanceOf(DisposalTripConflictError);
    });
  });
});
