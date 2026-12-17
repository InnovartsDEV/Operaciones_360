import { WasteRequestProgressService } from './waste-request-progress.service';
import { invalidateOrganizationModules } from '../../../../lib/organization-modules';
import {
  templateOffers,
  withTemplateStage,
} from '../../order-workflow/testing/template-workflow';

jest.mock('../../../../lib/role-permissions', () => ({
  getEffectiveRoles: jest.fn(),
}));

const ORG = 'org-1';
const REQUEST_ID = '0195f3c2-0000-7000-8000-0000000000a1';
const RESPEL = 'wt-respel';

type Flags = {
  status?: string;
  closeSuggestedAt?: Date | null;
  overageNotifiedAt?: Date | null;
  shortfallNotifiedAt?: Date | null;
};

function makeService(options: {
  request?: Flags | null;
  requestedKg?: number | null;
  entries?: {
    allocatedNetWeight: number;
    tripId?: string;
    ticketNumber?: number;
  }[];
  active?: number;
  pending?: number;
  tolerance?: number | null;
  modules?: string[];
  collections?: { quantity: number; factor: number | null }[];
}) {
  invalidateOrganizationModules(ORG);
  const request =
    options.request === null
      ? null
      : withTemplateStage({
          id: REQUEST_ID,
          folio: 'SOL-0001',
          status: 'PROGRAMADA',
          pendienteDeProgramacion: false,
          closeSuggestedAt: null,
          overageNotifiedAt: null,
          shortfallNotifiedAt: null,
          requesterName: 'Cliente Uno',
          clientId: 'client-1',
          ...options.request,
        });
  const tx = {
    order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    orderLine: { update: jest.fn().mockResolvedValue({}) },
    orderStatusChange: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    order: {
      findFirst: jest
        .fn()
        .mockImplementation(({ select }: { select: Record<string, unknown> }) =>
          Promise.resolve(
            'progressUpdatedAt' in select
              ? { progressUpdatedAt: new Date('2026-10-27T15:00:00.000Z') }
              : request,
          ),
        ),
    },
    orderLine: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'item-1',
          wasteTypeId: RESPEL,
          requestedKg:
            options.requestedKg === undefined ? 10000 : options.requestedKg,
          wasteType: { name: 'RESPEL' },
        },
      ]),
    },
    weighingEntry: {
      findMany: jest.fn().mockResolvedValue(
        (options.entries ?? []).map((entry, index) => ({
          wasteTypeId: RESPEL,
          allocatedNetWeight: entry.allocatedNetWeight,
          trip: {
            id: entry.tripId ?? `trip-${index + 1}`,
            ticketNumber: entry.ticketNumber ?? index + 1,
            plate: 'ABC123',
            serviceDate: new Date('2026-10-27T00:00:00.000Z'),
          },
        })),
      ),
    },
    organizationModule: {
      findMany: jest.fn().mockResolvedValue(
        (options.modules ?? ['TMS_CORE', 'WEIGHING']).map((module) => ({
          module,
        })),
      ),
    },
    stopCollection: {
      findMany: jest.fn().mockResolvedValue(
        (options.collections ?? []).map((collection, index) => ({
          wasteTypeId: RESPEL,
          quantity: collection.quantity,
          measurementUnit: {
            id: `mu-${index}`,
            attributes:
              collection.factor === null
                ? {}
                : { factor_conversion: collection.factor },
          },
          scheduledServiceResult: {
            scheduledService: {
              id: `ss-${index + 1}`,
              serviceDate: new Date('2026-10-27T00:00:00.000Z'),
            },
          },
        })),
      ),
    },
    tripStop: {
      count: jest
        .fn()
        .mockResolvedValueOnce(options.active ?? 2)
        .mockResolvedValueOnce(options.pending ?? 1),
      findMany: jest
        .fn()
        .mockResolvedValue([
          { externalRequestId: REQUEST_ID },
          { externalRequestId: null },
        ]),
    },
    orderNotificationSettings: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          options.tolerance === null || options.tolerance === undefined
            ? null
            : { closeTolerancePercent: options.tolerance },
        ),
    },
    $transaction: jest.fn((callback: (client: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const auditLogService = { record: jest.fn().mockResolvedValue(undefined) };
  const notifications = {
    notifyProgress: jest.fn().mockResolvedValue(undefined),
  };
  const transitions = {
    offers: jest.fn(templateOffers),
    resolve: jest.fn().mockResolvedValue({
      action: 'START_EXECUTION',
      to: 'EN_EJECUCION',
      category: 'IN_PROGRESS',
      record: {
        action: 'START_EXECUTION',
        trigger: 'SYSTEM',
        requirementsSnapshot: {},
        effect: {
          cancelProposals: null,
          cancelReceivingWindows: false,
          schedulingPending: null,
        },
      },
    }),
  };
  const service = new WasteRequestProgressService(
    prisma as never,
    auditLogService as never,
    notifications as never,
    transitions as never,
    undefined,
  );
  return {
    service,
    prisma,
    tx,
    auditLogService,
    notifications,
    transitions,
  };
}

function updateData(tx: { order: { updateMany: jest.Mock } }) {
  return (
    tx.order.updateMany.mock.calls[0] as [{ data: Record<string, unknown> }]
  )[0].data;
}

describe('WasteRequestProgressService', () => {
  describe('without the WEIGHING module', () => {
    it('starts execution with the quantities the driver recorded', async () => {
      const { service, prisma, tx } = makeService({
        modules: ['TMS_CORE'],
        collections: [{ quantity: 2, factor: 1000 }],
        active: 2,
        pending: 1,
      });

      await service.recompute(ORG, REQUEST_ID, {
        reason: 'REGISTRO_CONDUCTOR',
      });

      expect(prisma.weighingEntry.findMany).not.toHaveBeenCalled();
      expect(prisma.tripStop.count).toHaveBeenLastCalledWith({
        where: {
          externalRequestId: REQUEST_ID,
          status: { notIn: ['CANCELADO', 'EJECUTADO'] },
        },
      });
      expect(updateData(tx)).toMatchObject({
        deliveredKg: 2000,
        status: 'EN_EJECUCION',
        statusReason: 'En ejecución: primer servicio completado',
      });
      expect(tx.orderLine.update).toHaveBeenCalledWith({
        where: { id: 'item-1' },
        data: { deliveredKg: 2000 },
      });
    });

    it('ignores quantities whose unit has no kg factor', async () => {
      const { service, tx } = makeService({
        request: { status: 'EN_EJECUCION' },
        modules: ['TMS_CORE'],
        collections: [
          { quantity: 3, factor: null },
          { quantity: 500, factor: 1 },
        ],
        active: 2,
        pending: 1,
      });

      await service.recompute(ORG, REQUEST_ID);

      expect(updateData(tx)).toMatchObject({ deliveredKg: 500 });
    });

    it('warns about a shortfall in service terms once every service is completed', async () => {
      const { service, notifications } = makeService({
        request: { status: 'EN_EJECUCION' },
        modules: ['TMS_CORE'],
        collections: [{ quantity: 4000, factor: 1 }],
        active: 2,
        pending: 0,
      });

      await service.recompute(ORG, REQUEST_ID);

      expect(notifications.notifyProgress).toHaveBeenCalledWith(
        ORG,
        expect.objectContaining({
          notice: 'SHORTFALL',
          measuredBy: 'DRIVER',
          progress: expect.objectContaining({
            deliveredKg: 4000,
            trips: [],
          }) as unknown,
        }),
      );
    });
  });

  it('moves the request to EN_EJECUCION after the first weighed vehicle and stores the kg', async () => {
    const { service, tx, auditLogService, notifications, transitions } =
      makeService({
        entries: [{ allocatedNetWeight: 6800, ticketNumber: 41 }],
        active: 2,
        pending: 1,
      });

    await service.recompute(ORG, REQUEST_ID, {
      ticketNumber: 41,
      tripId: 'trip-1',
    });

    expect(updateData(tx)).toMatchObject({
      deliveredKg: 6800,
      pendienteDeProgramacion: false,
      status: 'EN_EJECUCION',
      statusReason: 'En ejecución: primer pesaje finalizado (tiquete N.º 41)',
    });
    expect(tx.orderLine.update).toHaveBeenCalledWith({
      where: { id: 'item-1' },
      data: { deliveredKg: 6800 },
    });
    expect(tx.order.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: REQUEST_ID, status: 'PROGRAMADA' },
      }),
    );
    expect(tx.orderStatusChange.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: ORG,
        orderId: REQUEST_ID,
        fromStatus: 'PROGRAMADA',
        toStatus: 'EN_EJECUCION',
        action: 'START_EXECUTION',
        trigger: 'SYSTEM',
        reason: 'En ejecución: primer pesaje finalizado (tiquete N.º 41)',
        changedByUserId: null,
      }) as unknown,
      select: { id: true },
    });
    expect(auditLogService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'wasteRequest.executionStarted' }),
    );
    expect(notifications.notifyProgress).not.toHaveBeenCalled();
    expect(transitions.resolve).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG,
        orderId: REQUEST_ID,
        from: 'PROGRAMADA',
        action: 'START_EXECUTION',
        facts: { 'viaje-finalizado': true },
      }),
    );
  });

  it('does not ask the workflow to start execution when the request was already running', async () => {
    const { service, transitions } = makeService({
      request: { status: 'EN_EJECUCION' },
      entries: [{ allocatedNetWeight: 6800, ticketNumber: 41 }],
      active: 2,
      pending: 1,
    });

    await service.recompute(ORG, REQUEST_ID);

    expect(transitions.resolve).not.toHaveBeenCalled();
  });

  it('suggests closing within the tolerance but never closes the request', async () => {
    const { service, tx, notifications } = makeService({
      request: { status: 'EN_EJECUCION' },
      entries: [{ allocatedNetWeight: 6800 }, { allocatedNetWeight: 3000 }],
      active: 2,
      pending: 0,
    });

    await service.recompute(ORG, REQUEST_ID);

    const data = updateData(tx);
    expect(data.status).toBeUndefined();
    expect(data.closeSuggestedAt).toBeInstanceOf(Date);
    expect(data.pendienteDeProgramacion).toBe(false);
    expect(notifications.notifyProgress).toHaveBeenCalledWith(
      ORG,
      expect.objectContaining({
        notice: 'CLOSE_SUGGESTED',
        folio: 'SOL-0001',
        progress: expect.objectContaining({
          deliveredKg: 9800,
          percent: 98,
        }) as unknown,
      }),
    );
  });

  it('uses the configured tolerance', async () => {
    const { service, notifications } = makeService({
      request: { status: 'EN_EJECUCION' },
      entries: [{ allocatedNetWeight: 9800 }],
      active: 2,
      pending: 1,
      tolerance: 0,
    });

    await service.recompute(ORG, REQUEST_ID);

    expect(notifications.notifyProgress).not.toHaveBeenCalled();
  });

  it('flags the shortfall when every vehicle was weighed below the threshold', async () => {
    const { service, tx, notifications } = makeService({
      request: { status: 'EN_EJECUCION' },
      entries: [{ allocatedNetWeight: 7000 }],
      active: 2,
      pending: 0,
    });

    await service.recompute(ORG, REQUEST_ID);

    const data = updateData(tx);
    expect(data.pendienteDeProgramacion).toBe(true);
    expect(data.shortfallNotifiedAt).toBeInstanceOf(Date);
    expect(notifications.notifyProgress).toHaveBeenCalledWith(
      ORG,
      expect.objectContaining({ notice: 'SHORTFALL' }),
    );
  });

  it('clears the shortfall mark once a new vehicle is pending', async () => {
    const { service, tx, notifications } = makeService({
      request: { status: 'EN_EJECUCION', shortfallNotifiedAt: new Date() },
      entries: [{ allocatedNetWeight: 7000 }],
      active: 3,
      pending: 1,
    });

    await service.recompute(ORG, REQUEST_ID);

    const data = updateData(tx);
    expect(data.shortfallNotifiedAt).toBeNull();
    expect(data.pendienteDeProgramacion).toBe(false);
    expect(notifications.notifyProgress).not.toHaveBeenCalled();
  });

  it('notifies overage once', async () => {
    const { service, notifications } = makeService({
      request: { status: 'EN_EJECUCION', closeSuggestedAt: new Date() },
      entries: [{ allocatedNetWeight: 11000 }],
      active: 2,
      pending: 1,
    });

    await service.recompute(ORG, REQUEST_ID);

    expect(notifications.notifyProgress).toHaveBeenCalledTimes(1);
    expect(notifications.notifyProgress).toHaveBeenCalledWith(
      ORG,
      expect.objectContaining({ notice: 'OVERAGE' }),
    );
  });

  it('notifies ALL_WEIGHED when the requested kg is unknown', async () => {
    const { service, tx, notifications } = makeService({
      request: { status: 'EN_EJECUCION' },
      requestedKg: null,
      entries: [{ allocatedNetWeight: 500 }],
      active: 1,
      pending: 0,
    });

    await service.recompute(ORG, REQUEST_ID);

    expect(updateData(tx).pendienteDeProgramacion).toBe(false);
    expect(notifications.notifyProgress).toHaveBeenCalledWith(
      ORG,
      expect.objectContaining({ notice: 'ALL_WEIGHED' }),
    );
  });

  it('marks the request pending when every vehicle was cancelled', async () => {
    const { service, tx } = makeService({ active: 0, pending: 0 });

    await service.recompute(ORG, REQUEST_ID);

    expect(updateData(tx)).toMatchObject({ pendienteDeProgramacion: true });
    expect(updateData(tx).status).toBeUndefined();
  });

  it('ignores requests that are not in progress', async () => {
    const { service, prisma } = makeService({ request: null });

    await service.recompute(ORG, REQUEST_ID);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('keeps going when a notice cannot be sent', async () => {
    const { service, notifications, tx } = makeService({
      request: { status: 'EN_EJECUCION' },
      entries: [{ allocatedNetWeight: 9900 }],
      active: 1,
      pending: 0,
    });
    notifications.notifyProgress.mockRejectedValue(new Error('smtp down'));

    await expect(service.recompute(ORG, REQUEST_ID)).resolves.toBeUndefined();
    expect(tx.order.updateMany).toHaveBeenCalled();
  });

  it('recomputes only requests linked by externalRequestId', async () => {
    const { service, prisma } = makeService({
      entries: [{ allocatedNetWeight: 100 }],
    });

    await service.recomputeForServices({
      organizationId: ORG,
      serviceIds: ['ss-1', 'ss-2'],
      tripId: 'trip-1',
      ticketNumber: 5,
    });

    expect(prisma.order.findFirst).toHaveBeenCalledTimes(1);
    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: REQUEST_ID }) as unknown,
      }),
    );
  });

  it('builds the progress with trips for the detail', async () => {
    const { service } = makeService({
      entries: [
        { allocatedNetWeight: 1800, tripId: 'trip-a', ticketNumber: 7 },
        { allocatedNetWeight: 900, tripId: 'trip-b', ticketNumber: 8 },
      ],
    });

    const progress = await service.getProgress(ORG, REQUEST_ID);

    expect(progress).toMatchObject({
      requestedKg: 10000,
      deliveredKg: 2700,
      shortfallKg: 7300,
      tolerancePercent: 5,
      updatedAt: '2026-10-27T15:00:00.000Z',
    });
    expect(progress.trips.map((trip) => trip.allocatedKg)).toEqual([1800, 900]);
  });
});
