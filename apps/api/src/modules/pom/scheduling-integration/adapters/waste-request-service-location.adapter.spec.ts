import { WasteRequestServiceLocationAdapter } from './waste-request-service-location.adapter';
import type { PrismaService } from '../../../platform/prisma/prisma.service';

function makeAdapter(findMany?: jest.Mock) {
  const prisma = {
    order: {
      findMany: findMany ?? jest.fn().mockResolvedValue([]),
    },
  } as unknown as PrismaService;

  return new WasteRequestServiceLocationAdapter(prisma);
}

describe('WasteRequestServiceLocationAdapter', () => {
  it('returns an empty object without querying when no external ids are given', async () => {
    const findMany = jest.fn();
    const adapter = makeAdapter(findMany);

    const result = await adapter.findServiceLocations('org-1', []);

    expect(result).toEqual({});
    expect(findMany).not.toHaveBeenCalled();
  });

  it('maps waste requests to their pickup location, keyed by id', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        id: 'wr-1',
        stops: [
          {
            lat: 10.4,
            lng: -75.5,
            address: 'Cra 7 #1-2',
          },
        ],
      },
    ]);
    const adapter = makeAdapter(findMany);

    const result = await adapter.findServiceLocations('org-1', ['wr-1']);

    expect(result).toEqual({
      'wr-1': { lat: 10.4, lng: -75.5, address: 'Cra 7 #1-2' },
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-1',
          id: { in: ['wr-1'] },
          deletedAt: null,
        },
      }),
    );
  });

  it('keeps the address even when the coordinates are null', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        id: 'wr-1',
        stops: [
          {
            lat: null,
            lng: null,
            address: 'Cra 7 #1-2',
          },
        ],
      },
    ]);
    const adapter = makeAdapter(findMany);

    const result = await adapter.findServiceLocations('org-1', ['wr-1']);

    expect(result).toEqual({
      'wr-1': { lat: null, lng: null, address: 'Cra 7 #1-2' },
    });
  });

  it('returns the delivery stop as the destination', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        id: 'wr-1',
        stops: [
          {
            kind: 'PICKUP',
            lat: 4.6,
            lng: -74.1,
            address: 'Calle 1',
            city: 'Bogotá',
          },
          {
            kind: 'DELIVERY',
            lat: 6.2,
            lng: -75.6,
            address: 'Bodega 3',
            city: 'Medellín',
          },
        ],
      },
    ]);
    const adapter = makeAdapter(findMany);

    const result = await adapter.findServiceLocations('org-1', ['wr-1']);

    expect(result).toEqual({
      'wr-1': {
        lat: 4.6,
        lng: -74.1,
        address: 'Calle 1',
        delivery: { lat: 6.2, lng: -75.6, address: 'Bodega 3, Medellín' },
      },
    });
  });
});
