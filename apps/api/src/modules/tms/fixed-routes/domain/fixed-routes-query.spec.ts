import { fixedRoutesQuerySchema } from '@repo/shared';

const UUID = '0190a000-0000-7000-8000-0000000000d1';

describe('fixedRoutesQuerySchema', () => {
  it('parses the filters and trims the search', () => {
    const parsed = fixedRoutesQuerySchema.parse({
      vehicleId: UUID,
      weekday: 'Lun',
      driverId: UUID,
      search: '  ABC-123  ',
    });

    expect(parsed.vehicleId).toBe(UUID);
    expect(parsed.weekday).toBe('Lun');
    expect(parsed.driverId).toBe(UUID);
    expect(parsed.search).toBe('ABC-123');
  });

  it('allows an empty query', () => {
    expect(fixedRoutesQuerySchema.parse({})).toEqual({});
  });

  it('rejects invalid ids, weekdays and long searches', () => {
    expect(
      fixedRoutesQuerySchema.safeParse({ vehicleId: 'veh-1' }).success,
    ).toBe(false);
    expect(
      fixedRoutesQuerySchema.safeParse({ driverId: 'drv-1' }).success,
    ).toBe(false);
    expect(fixedRoutesQuerySchema.safeParse({ weekday: 'Lunes' }).success).toBe(
      false,
    );
    expect(
      fixedRoutesQuerySchema.safeParse({ search: 'a'.repeat(101) }).success,
    ).toBe(false);
  });
});
