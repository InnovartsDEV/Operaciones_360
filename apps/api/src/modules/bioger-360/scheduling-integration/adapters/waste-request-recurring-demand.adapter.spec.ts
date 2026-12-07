import { WasteRequestRecurringDemandAdapter } from './waste-request-recurring-demand.adapter';
import type { PrismaService } from '../../../platform/prisma/prisma.service';

function makeAdapter(overrides: {
  clients?: unknown[];
  requests?: unknown[];
  parameters?: unknown[];
}) {
  const clientFindMany = jest.fn().mockResolvedValue(overrides.clients ?? []);
  const requestFindMany = jest.fn().mockResolvedValue(overrides.requests ?? []);
  const parameterFindMany = jest
    .fn()
    .mockResolvedValue(overrides.parameters ?? []);
  const prisma = {
    client: { findMany: clientFindMany },
    order: { findMany: requestFindMany },
    parameter: { findMany: parameterFindMany },
  } as unknown as PrismaService;

  return {
    adapter: new WasteRequestRecurringDemandAdapter(prisma),
    clientFindMany,
    requestFindMany,
    parameterFindMany,
  };
}

describe('WasteRequestRecurringDemandAdapter', () => {
  it('returns null when the client does not exist in the organization', async () => {
    const { adapter } = makeAdapter({});

    await expect(
      adapter.findClientRecurringReference('org-1', 'client-1'),
    ).resolves.toBeNull();
  });

  it('returns the client address with empty request fields when the client has no waste requests', async () => {
    const { adapter, parameterFindMany } = makeAdapter({
      clients: [{ id: 'client-1', address: 'Calle 1 #2-3' }],
    });

    await expect(
      adapter.findClientRecurringReference('org-1', 'client-1'),
    ).resolves.toEqual({
      weekdays: [],
      startDate: null,
      frequencyLabel: null,
      address: null,
      lat: null,
      lng: null,
      clientAddress: 'Calle 1 #2-3',
    });
    expect(parameterFindMany).not.toHaveBeenCalled();
  });

  it('maps the latest request into an ISO date, a frequency label and the client address', async () => {
    const { adapter, requestFindMany, clientFindMany } = makeAdapter({
      clients: [{ id: 'client-1', address: 'Calle 1 #2-3' }],
      requests: [
        {
          clientId: 'client-1',
          stops: [
            {
              weekdays: ['Lun', 'Mié'],
              startDate: new Date('2026-09-01T00:00:00.000Z'),
              frequencyId: 'param-1',
              address: 'Cra 7 #1-2',
              lat: 4.6,
              lng: -74.1,
            },
          ],
        },
      ],
      parameters: [{ id: 'param-1', name: 'Semanal' }],
    });

    const result = await adapter.findClientRecurringReference(
      'org-1',
      'client-1',
    );

    expect(result).toEqual({
      weekdays: ['Lun', 'Mié'],
      startDate: '2026-09-01',
      frequencyLabel: 'Semanal',
      address: 'Cra 7 #1-2',
      lat: 4.6,
      lng: -74.1,
      clientAddress: 'Calle 1 #2-3',
    });
    expect(clientFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: { in: ['client-1'] },
          organizationId: 'org-1',
          deletedAt: null,
        },
      }),
    );
    expect(requestFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-1',
          clientId: { in: ['client-1'] },
          deletedAt: null,
        },
        distinct: ['clientId'],
      }),
    );
  });

  it('leaves the frequency label null when the request has no frequency', async () => {
    const { adapter, parameterFindMany } = makeAdapter({
      clients: [{ id: 'client-1', address: null }],
      requests: [
        {
          clientId: 'client-1',
          stops: [
            {
              weekdays: [],
              startDate: null,
              frequencyId: null,
              address: null,
              lat: null,
              lng: null,
            },
          ],
        },
      ],
    });

    const result = await adapter.findClientRecurringReference(
      'org-1',
      'client-1',
    );

    expect(result?.frequencyLabel).toBeNull();
    expect(result?.startDate).toBeNull();
    expect(parameterFindMany).not.toHaveBeenCalled();
  });

  it('resolves many clients with a constant number of queries', async () => {
    const { adapter, clientFindMany, requestFindMany, parameterFindMany } =
      makeAdapter({
        clients: [
          { id: 'c1', address: 'A1' },
          { id: 'c2', address: 'A2' },
          { id: 'c3', address: null },
        ],
        requests: [
          {
            clientId: 'c2',
            stops: [
              {
                weekdays: ['Lun'],
                startDate: null,
                frequencyId: 'p1',
                address: 'R2',
                lat: null,
                lng: null,
              },
            ],
          },
        ],
        parameters: [{ id: 'p1', name: 'Semanal' }],
      });

    const result = await adapter.findClientRecurringReferences('org-1', [
      'c1',
      'c2',
      'c3',
      'c1',
      'missing',
    ]);

    expect(Object.keys(result).sort()).toEqual(['c1', 'c2', 'c3']);
    expect(result.c2.address).toBe('R2');
    expect(result.c1.clientAddress).toBe('A1');
    expect(clientFindMany).toHaveBeenCalledTimes(1);
    expect(requestFindMany).toHaveBeenCalledTimes(1);
    expect(parameterFindMany).toHaveBeenCalledTimes(1);
  });
});
