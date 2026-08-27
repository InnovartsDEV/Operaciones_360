import { WasteRequestRecurringDemandAdapter } from './waste-request-recurring-demand.adapter';
import type { PrismaService } from '../../../prisma/prisma.service';

function makeAdapter(overrides: {
  findFirst?: jest.Mock;
  findUnique?: jest.Mock;
}) {
  const prisma = {
    wasteRequest: {
      findFirst: overrides.findFirst ?? jest.fn().mockResolvedValue(null),
    },
    parameter: {
      findUnique: overrides.findUnique ?? jest.fn().mockResolvedValue(null),
    },
  } as unknown as PrismaService;

  return new WasteRequestRecurringDemandAdapter(prisma);
}

describe('WasteRequestRecurringDemandAdapter', () => {
  it('returns null when the client has no waste requests', async () => {
    const adapter = makeAdapter({});

    await expect(
      adapter.findClientRecurringReference('org-1', 'client-1'),
    ).resolves.toBeNull();
  });

  it('maps the latest request into an ISO date and a resolved frequency label', async () => {
    const findFirst = jest.fn().mockResolvedValue({
      pickupWeekdays: ['Lun', 'Mié'],
      pickupStartDate: new Date('2026-09-01T00:00:00.000Z'),
      pickupFrequencyId: 'param-1',
      pickupAddress: 'Cra 7 #1-2',
      pickupLat: 4.6,
      pickupLng: -74.1,
    });
    const findUnique = jest.fn().mockResolvedValue({ name: 'Semanal' });
    const adapter = makeAdapter({ findFirst, findUnique });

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
    });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-1',
          clientId: 'client-1',
          deletedAt: null,
        },
        orderBy: { submittedAt: 'desc' },
      }),
    );
  });

  it('leaves the frequency label null when the request has no frequency', async () => {
    const findFirst = jest.fn().mockResolvedValue({
      pickupWeekdays: [],
      pickupStartDate: null,
      pickupFrequencyId: null,
      pickupAddress: null,
      pickupLat: null,
      pickupLng: null,
    });
    const findUnique = jest.fn();
    const adapter = makeAdapter({ findFirst, findUnique });

    const result = await adapter.findClientRecurringReference(
      'org-1',
      'client-1',
    );

    expect(result?.frequencyLabel).toBeNull();
    expect(result?.startDate).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });
});
