import { WasteRequestDemandAdapter } from './waste-request-demand.adapter';
import type { PrismaService } from '../../../platform/prisma/prisma.service';

function makePrisma(overrides: { groupBy?: jest.Mock; findMany?: jest.Mock }) {
  return {
    orderLine: {
      groupBy: overrides.groupBy ?? jest.fn().mockResolvedValue([]),
    },
    parameter: {
      findMany: overrides.findMany ?? jest.fn().mockResolvedValue([]),
    },
  } as unknown as PrismaService;
}

describe('WasteRequestDemandAdapter', () => {
  describe('estimateClientDailyLoad', () => {
    it('returns null without querying when clientId is null', async () => {
      const groupBy = jest.fn();
      const adapter = new WasteRequestDemandAdapter(makePrisma({ groupBy }));

      const result = await adapter.estimateClientDailyLoad('org-1', null);

      expect(result).toBeNull();
      expect(groupBy).not.toHaveBeenCalled();
    });

    it('returns null when the client has no items', async () => {
      const groupBy = jest.fn().mockResolvedValue([]);
      const adapter = new WasteRequestDemandAdapter(makePrisma({ groupBy }));

      const result = await adapter.estimateClientDailyLoad('org-1', 'client-1');

      expect(result).toBeNull();
    });

    it('returns the plain average and excludes the given request when no target unit is given', async () => {
      const groupBy = jest.fn().mockResolvedValue([
        {
          measurementUnitId: 'u-kg',
          _sum: { approximateQuantity: 85 },
          _count: { _all: 2 },
        },
      ]);
      const adapter = new WasteRequestDemandAdapter(makePrisma({ groupBy }));

      const result = await adapter.estimateClientDailyLoad(
        'org-1',
        'client-1',
        'wr-self',
      );

      expect(groupBy).toHaveBeenCalledWith({
        by: ['measurementUnitId'],
        _sum: { approximateQuantity: true },
        _count: { _all: true },
        where: {
          wasteRequestId: { not: 'wr-self' },
          wasteRequest: { organizationId: 'org-1', clientId: 'client-1' },
        },
      });
      expect(result).toBe(42.5);
    });

    it('converts mixed units to the target unit before averaging', async () => {
      const groupBy = jest.fn().mockResolvedValue([
        {
          measurementUnitId: 'u-kg',
          _sum: { approximateQuantity: 500 },
          _count: { _all: 1 },
        },
        {
          measurementUnitId: 'u-ton',
          _sum: { approximateQuantity: 2 },
          _count: { _all: 1 },
        },
      ]);
      const findMany = jest.fn().mockResolvedValue([
        { id: 'u-kg', attributes: { factor_conversion: 1 } },
        { id: 'u-ton', attributes: { factor_conversion: 1000 } },
      ]);
      const adapter = new WasteRequestDemandAdapter(
        makePrisma({ groupBy, findMany }),
      );

      const result = await adapter.estimateClientDailyLoad(
        'org-1',
        'client-1',
        undefined,
        'u-kg',
      );

      expect(result).toBe(1250);
    });
  });
});
