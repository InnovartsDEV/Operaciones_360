import type { Prisma } from '@prisma/client';
import { PrismaScheduledServiceRepository } from './prisma-scheduled-service.repository';

const ORG = 'org-1';

function makeRepository() {
  const scheduledService = { findMany: jest.fn().mockResolvedValue([]) };
  const queryRaw = jest.fn();
  const prisma = { scheduledService, $queryRaw: queryRaw };
  const repository = new PrismaScheduledServiceRepository(
    prisma as never,
    {} as never,
  );
  return { repository, scheduledService, queryRaw };
}

function sqlOf(call: unknown[]): Prisma.Sql {
  return call[0] as Prisma.Sql;
}

const baseFilter = {
  startDate: '2026-09-28',
  endDate: '2026-10-04',
  limit: 25,
  offset: 0,
};

describe('PrismaScheduledServiceRepository.findPage', () => {
  it('joins vehicles and drivers and orders by plate, day and time', async () => {
    const { repository, queryRaw } = makeRepository();
    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: BigInt(0) }]);

    await repository.findPage(ORG, baseFilter);

    const listSql = sqlOf(queryRaw.mock.calls[0] as unknown[]);
    expect(listSql.sql).toContain(
      'LEFT JOIN vehicles v ON v.id::text = ss.vehicle_id',
    );
    expect(listSql.sql).toContain('LEFT JOIN drivers d ON d.id = ss.driver_id');
    expect(listSql.sql).toContain(
      'ORDER BY upper(v.plate) COLLATE "C" ASC NULLS LAST',
    );
    expect(listSql.sql).toContain('ss.pickup_time ASC NULLS FIRST');
    expect(listSql.sql).toContain('LIMIT');
    expect(listSql.values).toEqual(
      expect.arrayContaining([ORG, '2026-09-28', '2026-10-04', 25, 0]),
    );
    const countSql = sqlOf(queryRaw.mock.calls[1] as unknown[]);
    expect(countSql.sql).toContain('COUNT(*)');
    expect(countSql.sql).not.toContain('LIMIT');
  });

  it('adds every filter as a parameterized condition', async () => {
    const { repository, queryRaw } = makeRepository();
    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: BigInt(0) }]);

    await repository.findPage(ORG, {
      ...baseFilter,
      date: '2026-09-29',
      vehicleId: 'veh-1',
      driverId: '0190a000-0000-7000-8000-0000000000d1',
      statuses: ['PROGRAMADO', 'EN_RUTA'],
      priorities: ['ALTA'],
      source: 'AD_HOC',
    });

    const { sql, values } = sqlOf(queryRaw.mock.calls[0] as unknown[]);
    expect(sql).toContain('ss.service_date = ');
    expect(sql).toContain('ss.vehicle_id = ');
    expect(sql).toContain('ss.driver_id = ');
    expect(sql).toContain('ss.status::text IN (');
    expect(sql).toContain('ss.priority::text IN (');
    expect(sql).toContain('ss.source_type::text = ');
    expect(values).toEqual(
      expect.arrayContaining([
        '2026-09-29',
        'veh-1',
        'PROGRAMADO',
        'EN_RUTA',
        'ALTA',
        'AD_HOC',
      ]),
    );
  });

  it('filters overdue services excluding finished and cancelled ones', async () => {
    const { repository, queryRaw } = makeRepository();
    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: BigInt(0) }]);

    await repository.findPage(ORG, { ...baseFilter, overdue: true });

    const { sql } = sqlOf(queryRaw.mock.calls[0] as unknown[]);
    expect(sql).toContain(
      "ss.status::text NOT IN ('PENDIENTE_INGRESO', 'EJECUTADO', 'CANCELADO')",
    );
    expect(sql).toContain("now() AT TIME ZONE 'America/Bogota'");
  });

  it('searches label, number, plate and driver without accents and escapes wildcards', async () => {
    const { repository, queryRaw } = makeRepository();
    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: BigInt(0) }]);

    await repository.findPage(ORG, {
      ...baseFilter,
      search: ' Recolección_50% ',
    });

    const { sql, values } = sqlOf(queryRaw.mock.calls[0] as unknown[]);
    expect(sql).toContain('f_unaccent(ss.label)');
    expect(sql).toContain('f_unaccent(ss.service_number)');
    expect(sql).toContain('f_unaccent(v.plate)');
    expect(sql).toContain('f_unaccent(COALESCE(d.name, ss.driver_name))');
    expect(values).toContain('%recoleccion\\_50\\%%');
  });

  it('loads the rows of the page and keeps the ranked order and total', async () => {
    const { repository, scheduledService, queryRaw } = makeRepository();
    queryRaw
      .mockResolvedValueOnce([{ id: 'b' }, { id: 'a' }])
      .mockResolvedValueOnce([{ total: BigInt(42) }]);
    scheduledService.findMany.mockResolvedValue([
      { id: 'a', result: null, crew: [], wasteTypes: [] },
      { id: 'b', result: null, crew: [], wasteTypes: [] },
    ]);

    const page = await repository.findPage(ORG, baseFilter);

    expect(page.items.map((item) => item.id)).toEqual(['b', 'a']);
    expect(page.total).toBe(42);
    expect(page.previousVehicleId).toBeNull();
  });

  it('reports the vehicle of the row before the page when it is not the first page', async () => {
    const { repository, queryRaw } = makeRepository();
    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: BigInt(60) }])
      .mockResolvedValueOnce([{ vehicle_id: 'veh-9' }]);

    const page = await repository.findPage(ORG, { ...baseFilter, offset: 25 });

    const previousSql = sqlOf(queryRaw.mock.calls[2] as unknown[]);
    expect(previousSql.sql).toContain('LIMIT 1 OFFSET');
    expect(previousSql.values).toContain(24);
    expect(page.previousVehicleId).toBe('veh-9');
  });

  it('does not load rows when the page is empty', async () => {
    const { repository, scheduledService, queryRaw } = makeRepository();
    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: BigInt(0) }]);

    await expect(repository.findPage(ORG, baseFilter)).resolves.toEqual({
      items: [],
      total: 0,
      previousVehicleId: null,
    });
    expect(scheduledService.findMany).not.toHaveBeenCalled();
  });
});

describe('PrismaScheduledServiceRepository.summarizeRange', () => {
  it('groups by vehicle and day and maps the columns', async () => {
    const { repository, queryRaw } = makeRepository();
    queryRaw.mockResolvedValue([
      { vehicle_id: 'veh-1', date: '2026-09-28', count: 3, load: 12.5 },
    ]);

    const rows = await repository.summarizeRange(
      ORG,
      '2026-09-28',
      '2026-10-04',
    );

    const { sql } = sqlOf(queryRaw.mock.calls[0] as unknown[]);
    expect(sql).toContain('GROUP BY vehicle_id, service_date');
    expect(rows).toEqual([
      { vehicleId: 'veh-1', date: '2026-09-28', count: 3, load: 12.5 },
    ]);
  });
});
