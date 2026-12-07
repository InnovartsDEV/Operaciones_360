import { WasteRequestClientFinalDestinationAdapter } from './waste-request-client-final-destination.adapter';
import type { PrismaService } from '../../../platform/prisma/prisma.service';

function makeAdapter(findMany?: jest.Mock) {
  const prisma = {
    order: {
      findMany: findMany ?? jest.fn().mockResolvedValue([]),
    },
  } as unknown as PrismaService;

  return new WasteRequestClientFinalDestinationAdapter(prisma);
}

describe('WasteRequestClientFinalDestinationAdapter', () => {
  it('returns an empty object without querying when no client ids are given', async () => {
    const findMany = jest.fn();
    const adapter = makeAdapter(findMany);

    const result = await adapter.findClientFinalDestinationSiteIds('org-1', []);

    expect(result).toEqual({});
    expect(findMany).not.toHaveBeenCalled();
  });

  it('dedupes disposal site ids from the items of the latest request per client', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        clientId: 'client-1',
        items: [
          { wasteProfile: { disposalSiteId: 'ds-1' } },
          { wasteProfile: { disposalSiteId: 'ds-2' } },
          { wasteProfile: { disposalSiteId: 'ds-1' } },
        ],
      },
    ]);
    const adapter = makeAdapter(findMany);

    const result = await adapter.findClientFinalDestinationSiteIds('org-1', [
      'client-1',
    ]);

    expect(result).toEqual({ 'client-1': ['ds-1', 'ds-2'] });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-1',
          clientId: { in: ['client-1'] },
          deletedAt: null,
        },
        orderBy: { submittedAt: 'desc' },
      }),
    );
  });

  it('filters out items without a resolved disposal site', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        clientId: 'client-1',
        items: [
          { wasteProfile: { disposalSiteId: null } },
          { wasteProfile: { disposalSiteId: 'ds-1' } },
          { wasteProfile: { disposalSiteId: null } },
        ],
      },
    ]);
    const adapter = makeAdapter(findMany);

    const result = await adapter.findClientFinalDestinationSiteIds('org-1', [
      'client-1',
    ]);

    expect(result).toEqual({ 'client-1': ['ds-1'] });
  });

  it('maps an empty array when a client has no items', async () => {
    const findMany = jest
      .fn()
      .mockResolvedValue([{ clientId: 'client-1', items: [] }]);
    const adapter = makeAdapter(findMany);

    const result = await adapter.findClientFinalDestinationSiteIds('org-1', [
      'client-1',
    ]);

    expect(result).toEqual({ 'client-1': [] });
  });

  it('keeps only the most recent request per client, ordered desc by submittedAt', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        clientId: 'client-1',
        items: [{ wasteProfile: { disposalSiteId: 'ds-latest' } }],
      },
      {
        clientId: 'client-1',
        items: [{ wasteProfile: { disposalSiteId: 'ds-older' } }],
      },
      {
        clientId: 'client-2',
        items: [{ wasteProfile: { disposalSiteId: 'ds-2' } }],
      },
    ]);
    const adapter = makeAdapter(findMany);

    const result = await adapter.findClientFinalDestinationSiteIds('org-1', [
      'client-1',
      'client-2',
    ]);

    expect(result).toEqual({
      'client-1': ['ds-latest'],
      'client-2': ['ds-2'],
    });
  });

  it('skips rows without a client id', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        clientId: null,
        items: [{ wasteProfile: { disposalSiteId: 'ds-1' } }],
      },
    ]);
    const adapter = makeAdapter(findMany);

    const result = await adapter.findClientFinalDestinationSiteIds('org-1', [
      'client-1',
    ]);

    expect(result).toEqual({});
  });
});
