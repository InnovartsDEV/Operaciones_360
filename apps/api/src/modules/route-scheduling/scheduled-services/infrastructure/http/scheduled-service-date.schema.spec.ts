import {
  SCHEDULED_SERVICE_INVALID_DATE_MESSAGE,
  createScheduledServiceSchema,
  updateScheduledServiceSchema,
} from '@repo/shared';

function dateIssues(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return (result.error?.issues ?? [])
    .filter((issue) => issue.path[0] === 'serviceDate')
    .map((issue) => issue.message);
}

describe('serviceDate validation', () => {
  it.each([null, 20261031, true])(
    'rejects %p on edit with the Spanish message',
    (serviceDate) => {
      const result = updateScheduledServiceSchema.safeParse({ serviceDate });

      expect(result.success).toBe(false);
      expect(dateIssues(result)).toEqual([
        SCHEDULED_SERVICE_INVALID_DATE_MESSAGE,
      ]);
    },
  );

  it('rejects a missing date on create with the Spanish message', () => {
    const result = createScheduledServiceSchema.safeParse({
      vehicleId: 'veh-1',
      pickupTime: '08:00',
      wasteTypeIds: ['wt-1'],
    });

    expect(dateIssues(result)).toEqual([
      SCHEDULED_SERVICE_INVALID_DATE_MESSAGE,
    ]);
  });

  it('rejects a non existing calendar date', () => {
    const result = updateScheduledServiceSchema.safeParse({
      serviceDate: '2026-11-31',
    });

    expect(dateIssues(result)).toEqual([
      SCHEDULED_SERVICE_INVALID_DATE_MESSAGE,
    ]);
  });

  it('accepts a valid calendar date', () => {
    const result = updateScheduledServiceSchema.safeParse({
      serviceDate: '2026-10-29',
    });

    expect(result.success).toBe(true);
  });
});
