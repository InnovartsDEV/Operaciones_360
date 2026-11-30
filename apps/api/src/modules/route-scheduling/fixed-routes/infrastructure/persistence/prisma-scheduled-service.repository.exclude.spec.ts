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
  const tripStop = {
    findUnique: jest.fn().mockResolvedValue(null),
    deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const routeException = {
    findUnique: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue({ id: 'created' }),
    update: jest.fn().mockResolvedValue({ id: 'converted' }),
  };
  const $executeRaw = jest.fn().mockResolvedValue(0);
  const tx = { $executeRaw, tripStop, routeException };
  const prisma = {
    $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const repository = new PrismaScheduledServiceRepository(
    prisma as never,
    {} as never,
  );
  return { repository, tripStop, routeException, $executeRaw };
}

describe('PrismaScheduledServiceRepository.excludeStopOnDate', () => {
  it('takes the stop lock before reading the service or the exclusion', async () => {
    const { repository, tripStop, routeException, $executeRaw } = makePrisma();

    await repository.excludeStopOnDate(input);

    expect($executeRaw).toHaveBeenCalledTimes(1);
    expect($executeRaw).toHaveBeenCalledWith(
      expect.anything(),
      'fixed-route-stop:stop-1',
    );
    expect($executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tripStop.findUnique.mock.invocationCallOrder[0],
    );
    expect($executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      routeException.findUnique.mock.invocationCallOrder[0],
    );
  });

  it('creates the exclusion and deletes the service', async () => {
    const { repository, tripStop, routeException } = makePrisma();
    tripStop.findUnique.mockResolvedValue({
      id: 'ss-1',
      status: 'PROGRAMADO',
      result: null,
    });

    const result = await repository.excludeStopOnDate(input);

    expect(result).toEqual({ id: 'created' });
    expect(routeException.create).toHaveBeenCalledWith({
      data: {
        organizationId: 'org-1',
        fixedRouteStopId: 'stop-1',
        date: DATE,
        reason: 'Cliente cerrado',
      },
    });
    expect(tripStop.deleteMany).toHaveBeenCalledWith({
      where: { fixedRouteStopId: 'stop-1', serviceDate: DATE },
    });
  });

  it('deletes a moved service on a manually excluded day and returns the existing exclusion', async () => {
    const { repository, tripStop, routeException } = makePrisma();
    const existing = { id: 'manual-1', reason: 'Cliente cerrado' };
    tripStop.findUnique.mockResolvedValue({
      id: 'ss-1',
      status: 'PROGRAMADO',
      result: null,
    });
    routeException.findUnique.mockResolvedValue(existing);

    const result = await repository.excludeStopOnDate(input);

    expect(result).toBe(existing);
    expect(routeException.create).not.toHaveBeenCalled();
    expect(tripStop.deleteMany).toHaveBeenCalledWith({
      where: { fixedRouteStopId: 'stop-1', serviceDate: DATE },
    });
  });

  it('turns an automatic exclusion into a manual one with the given reason', async () => {
    const { repository, tripStop, routeException } = makePrisma();
    tripStop.findUnique.mockResolvedValue({
      id: 'ss-b',
      status: 'PROGRAMADO',
      result: null,
    });
    routeException.findUnique.mockResolvedValue({
      id: 'auto-1',
      reason: 'Reprogramado al 27/10/2026',
      rescheduledServiceId: 'ss-a',
    });

    const result = await repository.excludeStopOnDate(input);

    expect(result).toEqual({ id: 'converted' });
    expect(routeException.update).toHaveBeenCalledWith({
      where: { id: 'auto-1' },
      data: { rescheduledServiceId: null, reason: 'Cliente cerrado' },
    });
    expect(tripStop.deleteMany).toHaveBeenCalled();
  });

  it('rejects an already excluded day without a service', async () => {
    const { repository, tripStop, routeException } = makePrisma();
    routeException.findUnique.mockResolvedValue({ id: 'manual-1' });

    await expect(repository.excludeStopOnDate(input)).rejects.toBeInstanceOf(
      RouteStopAlreadyExcludedError,
    );
    expect(routeException.create).not.toHaveBeenCalled();
    expect(tripStop.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects a service with a recorded result and changes nothing', async () => {
    const { repository, tripStop, routeException } = makePrisma();
    tripStop.findUnique.mockResolvedValue({
      id: 'ss-1',
      status: 'PROGRAMADO',
      result: { id: 'result-1' },
    });

    await expect(repository.excludeStopOnDate(input)).rejects.toBeInstanceOf(
      ScheduledServiceHasCollectionError,
    );
    expect(routeException.create).not.toHaveBeenCalled();
    expect(tripStop.deleteMany).not.toHaveBeenCalled();
  });

  it.each(['PENDIENTE_INGRESO', 'EJECUTADO'])(
    'rejects a service in %s status and changes nothing',
    async (status) => {
      const { repository, tripStop, routeException } = makePrisma();
      tripStop.findUnique.mockResolvedValue({
        id: 'ss-1',
        status,
        result: null,
      });

      await expect(repository.excludeStopOnDate(input)).rejects.toBeInstanceOf(
        ScheduledServiceHasCollectionError,
      );
      expect(routeException.create).not.toHaveBeenCalled();
      expect(tripStop.deleteMany).not.toHaveBeenCalled();
    },
  );

  it('maps a concurrent unique violation to RouteStopAlreadyExcludedError', async () => {
    const { repository, routeException } = makePrisma();
    routeException.create.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }),
    );

    await expect(repository.excludeStopOnDate(input)).rejects.toBeInstanceOf(
      RouteStopAlreadyExcludedError,
    );
  });
});
