import {
  RouteStopAlreadyExcludedError,
  ScheduledServiceHasCollectionError,
} from '../../domain/ports/scheduled-service.repository.port';
import { PrismaScheduledServiceRepository } from './prisma-scheduled-service.repository';

const DATE = new Date('2026-10-19T00:00:00.000Z');
const input = {
  organizationId: 'org-1',
  fixedRouteStopId: 'stop-1',
  date: DATE,
  reason: 'Cliente cerrado',
};

function makePrisma() {
  const scheduledService = {
    findUnique: jest.fn().mockResolvedValue(null),
    deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const routeExclusion = {
    findUnique: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue({ id: 'created' }),
  };
  const tx = { scheduledService, routeExclusion };
  const prisma = {
    $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const repository = new PrismaScheduledServiceRepository(
    prisma as never,
    {} as never,
  );
  return { repository, scheduledService, routeExclusion };
}

describe('PrismaScheduledServiceRepository.excludeStopOnDate', () => {
  it('creates the exclusion and deletes the service', async () => {
    const { repository, scheduledService, routeExclusion } = makePrisma();
    scheduledService.findUnique.mockResolvedValue({
      id: 'ss-1',
      status: 'PROGRAMADO',
      result: null,
    });

    const result = await repository.excludeStopOnDate(input);

    expect(result).toEqual({ id: 'created' });
    expect(routeExclusion.create).toHaveBeenCalledWith({
      data: {
        organizationId: 'org-1',
        fixedRouteStopId: 'stop-1',
        date: DATE,
        reason: 'Cliente cerrado',
      },
    });
    expect(scheduledService.deleteMany).toHaveBeenCalledWith({
      where: { fixedRouteStopId: 'stop-1', serviceDate: DATE },
    });
  });

  it('deletes a moved service on a manually excluded day and returns the existing exclusion', async () => {
    const { repository, scheduledService, routeExclusion } = makePrisma();
    const existing = { id: 'manual-1', reason: 'Cliente cerrado' };
    scheduledService.findUnique.mockResolvedValue({
      id: 'ss-1',
      status: 'PROGRAMADO',
      result: null,
    });
    routeExclusion.findUnique.mockResolvedValue(existing);

    const result = await repository.excludeStopOnDate(input);

    expect(result).toBe(existing);
    expect(routeExclusion.create).not.toHaveBeenCalled();
    expect(scheduledService.deleteMany).toHaveBeenCalledWith({
      where: { fixedRouteStopId: 'stop-1', serviceDate: DATE },
    });
  });

  it('rejects an already excluded day without a service', async () => {
    const { repository, scheduledService, routeExclusion } = makePrisma();
    routeExclusion.findUnique.mockResolvedValue({ id: 'manual-1' });

    await expect(repository.excludeStopOnDate(input)).rejects.toBeInstanceOf(
      RouteStopAlreadyExcludedError,
    );
    expect(routeExclusion.create).not.toHaveBeenCalled();
    expect(scheduledService.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects a service with a recorded result and changes nothing', async () => {
    const { repository, scheduledService, routeExclusion } = makePrisma();
    scheduledService.findUnique.mockResolvedValue({
      id: 'ss-1',
      status: 'PROGRAMADO',
      result: { id: 'result-1' },
    });

    await expect(repository.excludeStopOnDate(input)).rejects.toBeInstanceOf(
      ScheduledServiceHasCollectionError,
    );
    expect(routeExclusion.create).not.toHaveBeenCalled();
    expect(scheduledService.deleteMany).not.toHaveBeenCalled();
  });

  it.each(['PENDIENTE_INGRESO', 'EJECUTADO'])(
    'rejects a service in %s status and changes nothing',
    async (status) => {
      const { repository, scheduledService, routeExclusion } = makePrisma();
      scheduledService.findUnique.mockResolvedValue({
        id: 'ss-1',
        status,
        result: null,
      });

      await expect(repository.excludeStopOnDate(input)).rejects.toBeInstanceOf(
        ScheduledServiceHasCollectionError,
      );
      expect(routeExclusion.create).not.toHaveBeenCalled();
      expect(scheduledService.deleteMany).not.toHaveBeenCalled();
    },
  );

  it('maps a concurrent unique violation to RouteStopAlreadyExcludedError', async () => {
    const { repository, routeExclusion } = makePrisma();
    routeExclusion.create.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }),
    );

    await expect(repository.excludeStopOnDate(input)).rejects.toBeInstanceOf(
      RouteStopAlreadyExcludedError,
    );
  });
});
