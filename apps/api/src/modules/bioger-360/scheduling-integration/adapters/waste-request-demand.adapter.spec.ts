import { WasteRequestDemandAdapter } from './waste-request-demand.adapter';
import type { PrismaService } from '../../../prisma/prisma.service';

function makePrisma(overrides: {
  findMany?: jest.Mock;
  aggregate?: jest.Mock;
}) {
  return {
    wasteRequest: {
      findMany: overrides.findMany ?? jest.fn().mockResolvedValue([]),
    },
    wasteRequestItem: {
      aggregate:
        overrides.aggregate ??
        jest.fn().mockResolvedValue({ _avg: { approximateQuantity: null } }),
    },
  } as unknown as PrismaService;
}

describe('WasteRequestDemandAdapter', () => {
  describe('findCommitmentsByDate', () => {
    it('filters by RECHAZADA/CERRADA status and maps to ScheduledWasteRequestService', async () => {
      const findMany = jest.fn().mockResolvedValue([
        {
          id: 'wr-1',
          folio: 'RCH-00001',
          scheduledVehicleId: 'veh-1',
          requesterName: 'Cliente Uno',
          scheduledDriverName: 'Juan',
          scheduledPickupTime: '09:00',
          scheduledDurationMinutes: 60,
        },
      ]);
      const adapter = new WasteRequestDemandAdapter(makePrisma({ findMany }));
      const date = new Date('2026-08-27T00:00:00.000Z');

      const result = await adapter.findCommitmentsByDate('org-1', date);

      expect(findMany).toHaveBeenCalledWith({
        where: {
          organizationId: 'org-1',
          scheduledVehicleId: { not: null },
          scheduledPickupDate: date,
          status: { notIn: ['RECHAZADA', 'CERRADA'] },
        },
      });
      expect(result).toEqual([
        {
          id: 'wr-1',
          folio: 'RCH-00001',
          vehicleId: 'veh-1',
          requesterName: 'Cliente Uno',
          driverName: 'Juan',
          serviceDate: '2026-08-27',
          pickupTime: '09:00',
          durationMinutes: 60,
        },
      ]);
    });
  });

  describe('findVehicleLoadsByDate', () => {
    it('sums item quantities per request and applies excludeRequestId when provided', async () => {
      const findMany = jest.fn().mockResolvedValue([
        {
          id: 'wr-2',
          folio: 'RCH-00002',
          items: [{ approximateQuantity: 10 }, { approximateQuantity: 5 }],
          scheduledPickupTime: '09:00',
          scheduledDurationMinutes: 60,
        },
      ]);
      const adapter = new WasteRequestDemandAdapter(makePrisma({ findMany }));
      const date = new Date('2026-08-27T00:00:00.000Z');

      const result = await adapter.findVehicleLoadsByDate(
        'org-1',
        'veh-1',
        date,
        'wr-self',
      );

      expect(findMany).toHaveBeenCalledWith({
        where: {
          organizationId: 'org-1',
          scheduledVehicleId: 'veh-1',
          scheduledPickupDate: date,
          id: { not: 'wr-self' },
          status: { notIn: ['RECHAZADA', 'CERRADA'] },
        },
        include: { items: true },
      });
      expect(result).toEqual([
        {
          id: 'wr-2',
          label: 'RCH-00002',
          estimatedLoad: 15,
          pickupTime: '09:00',
          durationMinutes: 60,
        },
      ]);
    });

    it('omits the id filter when no excludeRequestId is given', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const adapter = new WasteRequestDemandAdapter(makePrisma({ findMany }));

      await adapter.findVehicleLoadsByDate(
        'org-1',
        'veh-1',
        new Date('2026-08-27T00:00:00.000Z'),
      );

      const calls = findMany.mock.calls as Array<[{ where: { id?: unknown } }]>;
      expect(calls[0][0].where.id).toBeUndefined();
    });
  });

  describe('estimateClientDailyLoad', () => {
    it('returns null without querying when clientId is null', async () => {
      const aggregate = jest.fn();
      const adapter = new WasteRequestDemandAdapter(makePrisma({ aggregate }));

      const result = await adapter.estimateClientDailyLoad('org-1', null);

      expect(result).toBeNull();
      expect(aggregate).not.toHaveBeenCalled();
    });

    it('returns null when the aggregate average is null', async () => {
      const aggregate = jest
        .fn()
        .mockResolvedValue({ _avg: { approximateQuantity: null } });
      const adapter = new WasteRequestDemandAdapter(makePrisma({ aggregate }));

      const result = await adapter.estimateClientDailyLoad('org-1', 'client-1');

      expect(result).toBeNull();
    });

    it('returns the numeric average and excludes the given request when provided', async () => {
      const aggregate = jest
        .fn()
        .mockResolvedValue({ _avg: { approximateQuantity: 42.5 } });
      const adapter = new WasteRequestDemandAdapter(makePrisma({ aggregate }));

      const result = await adapter.estimateClientDailyLoad(
        'org-1',
        'client-1',
        'wr-self',
      );

      expect(aggregate).toHaveBeenCalledWith({
        _avg: { approximateQuantity: true },
        where: {
          wasteRequestId: { not: 'wr-self' },
          wasteRequest: { organizationId: 'org-1', clientId: 'client-1' },
        },
      });
      expect(result).toBe(42.5);
    });
  });
});
