import { ScheduledServiceLockedError } from '../../domain/ports/scheduled-service.repository.port';
import { PrismaScheduledServiceRepository } from './prisma-scheduled-service.repository';

function containing<T extends object>(value: T): T {
  return expect.objectContaining(value) as T;
}

const COMPLETED = ['PENDIENTE_INGRESO', 'EJECUTADO'];

function makePrisma(lockedCount = 0) {
  const scheduledService = {
    count: jest.fn().mockResolvedValue(lockedCount),
    deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    findMany: jest.fn().mockResolvedValue([]),
    updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    findUnique: jest.fn().mockResolvedValue(null),
    findUniqueOrThrow: jest.fn().mockResolvedValue({
      id: 'ss-1',
      result: null,
      crew: [],
      wasteTypes: [],
    }),
    create: jest.fn(),
  };
  const scheduledServiceCrewMember = {
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    createMany: jest.fn().mockResolvedValue({ count: 0 }),
  };
  const scheduledServiceWasteType = {
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    createMany: jest.fn().mockResolvedValue({ count: 0 }),
  };
  const tx = {
    scheduledService,
    scheduledServiceCrewMember,
    scheduledServiceWasteType,
  };
  const prisma = {
    ...tx,
    $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const repository = new PrismaScheduledServiceRepository(
    prisma as never,
    {} as never,
  );
  return { repository, scheduledService, scheduledServiceCrewMember };
}

const adHocInput = {
  organizationId: 'org-1',
  vehicleId: 'v-2',
  clientId: 'client-1',
  serviceDate: new Date('2026-09-29T00:00:00.000Z'),
  pickupTime: '10:00',
  durationMinutes: 60,
  driverId: null,
  driverName: 'Juan',
  label: 'RCH-1',
  estimatedLoad: 5,
  notificationEmail: null,
  externalRequestId: 'wr-1',
  priority: 'MEDIA' as const,
  crew: [{ name: 'Pedro', documentNumber: '123', role: null, email: null }],
  wasteTypeIds: [] as string[],
};

describe('PrismaScheduledServiceRepository', () => {
  describe('deleteByExternalRequestId', () => {
    it('deletes the services of the request when none was collected', async () => {
      const { repository, scheduledService } = makePrisma(0);

      await repository.deleteByExternalRequestId('wr-1');

      expect(scheduledService.count).toHaveBeenCalledWith({
        where: { externalRequestId: 'wr-1', status: { in: COMPLETED } },
      });
      expect(scheduledService.deleteMany).toHaveBeenCalledWith({
        where: { externalRequestId: 'wr-1' },
      });
    });

    it('throws ScheduledServiceLockedError when a service was already collected', async () => {
      const { repository, scheduledService } = makePrisma(1);

      await expect(
        repository.deleteByExternalRequestId('wr-1'),
      ).rejects.toBeInstanceOf(ScheduledServiceLockedError);
      expect(scheduledService.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('deleteByStopAndDate', () => {
    it('never deletes services whose collection was recorded', async () => {
      const { repository, scheduledService } = makePrisma();
      const date = new Date('2026-09-28T00:00:00.000Z');

      await repository.deleteByStopAndDate('stop-1', date);

      expect(scheduledService.deleteMany).toHaveBeenCalledWith({
        where: {
          fixedRouteStopId: 'stop-1',
          serviceDate: date,
          status: { notIn: COMPLETED },
        },
      });
    });
  });

  describe('hasCompletedForStopAndDate', () => {
    it.each([
      [0, false],
      [1, true],
    ])('with %i collected services returns %s', async (count, expected) => {
      const { repository } = makePrisma(count);

      await expect(
        repository.hasCompletedForStopAndDate('stop-1', new Date()),
      ).resolves.toBe(expected);
    });
  });

  describe('upsertAdHoc', () => {
    it('updates the vehicle, date and crew of a service not collected yet', async () => {
      const { repository, scheduledService, scheduledServiceCrewMember } =
        makePrisma();
      scheduledService.findUnique.mockResolvedValue({
        id: 'ss-1',
        status: 'PROGRAMADO',
      });
      scheduledService.updateMany.mockResolvedValue({ count: 1 });

      await repository.upsertAdHoc(adHocInput);

      expect(scheduledService.updateMany).toHaveBeenCalledWith({
        where: { id: 'ss-1', status: { notIn: COMPLETED } },
        data: containing({
          vehicleId: 'v-2',
          serviceDate: adHocInput.serviceDate,
        }),
      });
      expect(scheduledServiceCrewMember.createMany).toHaveBeenCalledWith({
        data: [
          {
            scheduledServiceId: 'ss-1',
            name: 'Pedro',
            documentNumber: '123',
            role: null,
            email: null,
          },
        ],
      });
    });

    it.each(COMPLETED)(
      'throws ScheduledServiceLockedError and keeps a %s service untouched',
      async (status) => {
        const { repository, scheduledService, scheduledServiceCrewMember } =
          makePrisma();
        scheduledService.findUnique.mockResolvedValue({ id: 'ss-1', status });

        await expect(repository.upsertAdHoc(adHocInput)).rejects.toBeInstanceOf(
          ScheduledServiceLockedError,
        );
        expect(scheduledService.updateMany).not.toHaveBeenCalled();
        expect(scheduledServiceCrewMember.deleteMany).not.toHaveBeenCalled();
      },
    );

    it('throws ScheduledServiceLockedError when the collection is recorded concurrently', async () => {
      const { repository, scheduledService, scheduledServiceCrewMember } =
        makePrisma();
      scheduledService.findUnique.mockResolvedValue({
        id: 'ss-1',
        status: 'RECOLECTANDO',
      });
      scheduledService.updateMany.mockResolvedValue({ count: 0 });

      await expect(repository.upsertAdHoc(adHocInput)).rejects.toBeInstanceOf(
        ScheduledServiceLockedError,
      );
      expect(scheduledServiceCrewMember.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('reassignVehicle', () => {
    it('only moves services whose collection was not recorded yet', async () => {
      const { repository, scheduledService } = makePrisma();
      scheduledService.findMany
        .mockResolvedValueOnce([{ id: 's-1' }])
        .mockResolvedValueOnce([]);
      const date = new Date('2026-09-28T00:00:00.000Z');

      await repository.reassignVehicle('org-1', 'v-1', 'v-2', date);

      expect(scheduledService.findMany).toHaveBeenNthCalledWith(1, {
        where: {
          organizationId: 'org-1',
          vehicleId: 'v-1',
          serviceDate: date,
          status: { notIn: COMPLETED },
        },
        select: { id: true },
      });
      expect(scheduledService.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['s-1'] }, status: { notIn: COMPLETED } },
        data: { vehicleId: 'v-2' },
      });
    });

    it('returns no services when every service of the day was collected', async () => {
      const { repository, scheduledService } = makePrisma();

      await expect(
        repository.reassignVehicle('org-1', 'v-1', 'v-2', new Date()),
      ).resolves.toEqual([]);
      expect(scheduledService.updateMany).not.toHaveBeenCalled();
    });
  });
});
