import {
  compareScheduleRows,
  filterAndSortScheduleRows,
  matchesScheduleFilters,
  paginateScheduleRows,
  scheduleServicesQuerySchema,
  type ScheduleRowLike,
} from '@repo/shared';

function row(overrides: Partial<ScheduleRowLike> = {}): ScheduleRowLike {
  return {
    id: 's-1',
    vehicleId: 'veh-1',
    driverId: 'drv-1',
    status: 'PROGRAMADO',
    priority: 'MEDIA',
    sourceType: 'FIXED_ROUTE',
    serviceDate: '2026-09-28T00:00:00.000Z',
    pickupTime: null,
    createdAt: '2026-09-27T10:00:00.000Z',
    label: null,
    serviceNumber: 'SRV-001',
    vehiclePlate: 'ABC123',
    driverDisplayName: 'Ana Pérez',
    ...overrides,
  };
}

describe('matchesScheduleFilters', () => {
  it('filters by range, vehicle, driver, status, priority and source', () => {
    const target = row({ status: 'EN_RUTA', priority: 'ALTA' });

    expect(
      matchesScheduleFilters(target, { from: '2026-09-28', to: '2026-09-28' }),
    ).toBe(true);
    expect(
      matchesScheduleFilters(target, { from: '2026-09-28', to: '2026-10-04' }),
    ).toBe(true);
    expect(
      matchesScheduleFilters(target, { from: '2026-09-29', to: '2026-10-04' }),
    ).toBe(false);
    expect(
      matchesScheduleFilters(target, { from: '2026-09-01', to: '2026-09-27' }),
    ).toBe(false);
    expect(matchesScheduleFilters(target, { vehicleId: 'veh-2' })).toBe(false);
    expect(matchesScheduleFilters(target, { driverId: 'drv-1' })).toBe(true);
    expect(
      matchesScheduleFilters(target, { status: ['EN_RUTA', 'EJECUTADO'] }),
    ).toBe(true);
    expect(matchesScheduleFilters(target, { status: ['PROGRAMADO'] })).toBe(
      false,
    );
    expect(matchesScheduleFilters(target, { priority: ['URGENTE'] })).toBe(
      false,
    );
    expect(matchesScheduleFilters(target, { source: 'AD_HOC' })).toBe(false);
  });

  it('searches label, service number, plate and driver ignoring accents, case and separators', () => {
    const target = row({ label: 'Recolección Norte' });

    expect(matchesScheduleFilters(target, { search: 'recoleccion' })).toBe(
      true,
    );
    expect(matchesScheduleFilters(target, { search: 'srv 001' })).toBe(true);
    expect(matchesScheduleFilters(target, { search: 'abc-123' })).toBe(true);
    expect(matchesScheduleFilters(target, { search: 'perez' })).toBe(true);
    expect(matchesScheduleFilters(target, { search: 'zzz' })).toBe(false);
  });
});

describe('compareScheduleRows', () => {
  it('orders by plate, day, time with untimed first, creation and id', () => {
    const rows = [
      row({ id: 'e', vehiclePlate: null }),
      row({ id: 'd', vehiclePlate: 'BBB222' }),
      row({ id: 'c', pickupTime: '09:00' }),
      row({ id: 'b', pickupTime: null }),
      row({ id: 'a', serviceDate: '2026-09-27T00:00:00.000Z' }),
    ];

    const sorted = filterAndSortScheduleRows(rows, {}).map((item) => item.id);

    expect(sorted).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('is stable for equal rows by creation date then id', () => {
    const first = row({ id: 'x', createdAt: '2026-09-27T09:00:00.000Z' });
    const second = row({ id: 'y', createdAt: '2026-09-27T10:00:00.000Z' });

    expect(compareScheduleRows(first, second)).toBeLessThan(0);
    expect(compareScheduleRows(second, first)).toBeGreaterThan(0);
    expect(compareScheduleRows(first, first)).toBe(0);
  });
});

describe('paginateScheduleRows', () => {
  it('slices the page and keeps the total', () => {
    const rows = Array.from({ length: 7 }, (_, index) => index);

    expect(paginateScheduleRows(rows, 3, 3)).toEqual({
      items: [3, 4, 5],
      total: 7,
    });
  });
});

describe('scheduleServicesQuerySchema', () => {
  it('parses csv filters and applies pagination defaults', () => {
    const parsed = scheduleServicesQuerySchema.parse({
      from: '2026-09-28',
      end: '2026-10-04',
      status: 'PROGRAMADO,EN_RUTA',
      priority: 'ALTA',
    });

    expect(parsed.from).toBe('2026-09-28');
    expect(parsed.end).toBe('2026-10-04');
    expect(parsed.status).toEqual(['PROGRAMADO', 'EN_RUTA']);
    expect(parsed.priority).toEqual(['ALTA']);
    expect(parsed.limit).toBe(50);
    expect(parsed.offset).toBe(0);
  });

  it('rejects a day outside the range, an inverted range, a bad status and a huge limit', () => {
    expect(
      scheduleServicesQuerySchema.safeParse({
        from: '2026-09-28',
        end: '2026-10-04',
        date: '2026-10-05',
      }).success,
    ).toBe(false);
    expect(
      scheduleServicesQuerySchema.safeParse({
        from: '2026-10-04',
        end: '2026-09-28',
      }).success,
    ).toBe(false);
    expect(
      scheduleServicesQuerySchema.safeParse({
        from: '2026-09-28',
        status: 'NOPE',
      }).success,
    ).toBe(false);
    expect(
      scheduleServicesQuerySchema.safeParse({
        from: '2026-09-28',
        limit: '501',
      }).success,
    ).toBe(false);
  });
});
