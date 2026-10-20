import { RouteDepartureAlreadyExistsError } from '../../domain/ports/route-departure.repository.port';
import { PrismaRouteDepartureRepository } from './prisma-route-departure.repository';

const DATE = new Date(Date.UTC(2026, 8, 26));
const DEPARTED_AT = new Date('2026-09-26T12:00:00.000Z');

const input = {
  organizationId: 'org-1',
  fixedRouteId: 'route-1',
  vehicleId: 'v-1',
  driverId: 'driver-1',
  serviceDate: DATE,
  departedAt: DEPARTED_AT,
  lat: 4.6,
  lng: -74.1,
  crew: [{ id: 'c-1', name: 'Luis', documentNumber: '1', role: null }],
  checklist: {
    documents: true,
    maintenance: true,
    fuel: true,
    safetyKit: true,
  },
  serviceIdsToConfirm: ['s-1', 's-2'],
  registerVehicleDeparture: false,
};

function build() {
  const tx = {
    routeDeparture: {
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'dep-1', createdAt: new Date(), ...data }),
      ),
    },
    scheduledService: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
  };
  const prisma = {
    $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
    routeDeparture: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const repository = new PrismaRouteDepartureRepository(prisma as never);
  return { repository, prisma, tx };
}

describe('PrismaRouteDepartureRepository.startRoute', () => {
  it('creates the departure and confirms only PROGRAMADO fixed-route services of that route and date in the same transaction', async () => {
    const { repository, prisma, tx } = build();
    const departure = await repository.startRoute(input);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const expectedData: unknown = expect.objectContaining({
      fixedRouteId: 'route-1',
      serviceDate: DATE,
      departedAt: DEPARTED_AT,
      crew: input.crew,
      checklist: input.checklist,
    });
    expect(tx.routeDeparture.create).toHaveBeenCalledWith({
      data: expectedData,
    });
    expect(tx.scheduledService.updateMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['s-1', 's-2'] },
        organizationId: 'org-1',
        fixedRouteId: 'route-1',
        serviceDate: DATE,
        sourceType: 'FIXED_ROUTE',
        status: 'PROGRAMADO',
      },
      data: { status: 'CONFIRMADO', confirmedAt: DEPARTED_AT },
    });
    expect(departure).toMatchObject({
      id: 'dep-1',
      lat: 4.6,
      crew: input.crew,
      checklist: input.checklist,
    });
  });

  it('skips the service update when there is nothing to confirm', async () => {
    const { repository, tx } = build();
    await repository.startRoute({ ...input, serviceIdsToConfirm: [] });
    expect(tx.scheduledService.updateMany).not.toHaveBeenCalled();
  });

  it('maps the unique constraint violation to RouteDepartureAlreadyExistsError', async () => {
    const { repository, tx } = build();
    tx.routeDeparture.create.mockRejectedValueOnce(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }),
    );
    await expect(repository.startRoute(input)).rejects.toBeInstanceOf(
      RouteDepartureAlreadyExistsError,
    );
    expect(tx.scheduledService.updateMany).not.toHaveBeenCalled();
  });

  it('rethrows other errors', async () => {
    const { repository, tx } = build();
    tx.scheduledService.updateMany.mockRejectedValueOnce(new Error('db down'));
    await expect(repository.startRoute(input)).rejects.toThrow('db down');
  });
});

describe('PrismaRouteDepartureRepository.findForRoutesOnDate', () => {
  it('does not query without route ids', async () => {
    const { repository, prisma } = build();
    await expect(repository.findForRoutesOnDate([], DATE)).resolves.toEqual([]);
    expect(prisma.routeDeparture.findMany).not.toHaveBeenCalled();
  });
});
