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
    aggregate: jest.fn().mockResolvedValue({ _max: { requestSequence: null } }),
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
    { next: jest.fn().mockResolvedValue('SRV-1') } as never,
  );
  return { repository, scheduledService, scheduledServiceCrewMember };
}

const adHocInput = {
  organizationId: 'org-1',
  vehicleId: 'v-2',
  clientId: 'client-1',
  serviceDate: new Date('2026-09-29T00:00:00.000Z'),
  pickupTime: '10:00',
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

  describe('createAdHoc', () => {
    it('creates a new service with the next request sequence even when the request already has services', async () => {
      const { repository, scheduledService } = makePrisma();
      scheduledService.aggregate.mockResolvedValue({
        _max: { requestSequence: 2 },
      });
      scheduledService.create.mockResolvedValue({
        id: 'ss-3',
        result: null,
        crew: [],
        wasteTypes: [],
      });

      await repository.createAdHoc(adHocInput);

      expect(scheduledService.findUnique).not.toHaveBeenCalled();
      expect(scheduledService.updateMany).not.toHaveBeenCalled();
      expect(scheduledService.aggregate).toHaveBeenCalledWith({
        where: { externalRequestId: 'wr-1' },
        _max: { requestSequence: true },
      });
      expect(scheduledService.create).toHaveBeenCalledWith(
        containing({
          data: containing({
            externalRequestId: 'wr-1',
            requestSequence: 3,
            serviceNumber: 'SRV-1',
            sourceType: 'AD_HOC',
          }),
        }),
      );
    });

    it('starts the request sequence at 1', async () => {
      const { repository, scheduledService } = makePrisma();
      scheduledService.create.mockResolvedValue({
        id: 'ss-1',
        result: null,
        crew: [],
        wasteTypes: [],
      });

      await repository.createAdHoc(adHocInput);

      expect(scheduledService.create).toHaveBeenCalledWith(
        containing({ data: containing({ requestSequence: 1 }) }),
      );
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
