import { WasteRequestDemandAdapter } from './waste-request-demand.adapter';
import type { PrismaService } from '../../../prisma/prisma.service';

function makePrisma(overrides: { aggregate?: jest.Mock }) {
  return {
    wasteRequestItem: {
      aggregate:
        overrides.aggregate ??
        jest.fn().mockResolvedValue({ _avg: { approximateQuantity: null } }),
    },
  } as unknown as PrismaService;
}

describe('WasteRequestDemandAdapter', () => {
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
