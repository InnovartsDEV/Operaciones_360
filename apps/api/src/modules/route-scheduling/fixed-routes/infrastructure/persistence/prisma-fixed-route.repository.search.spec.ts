import type { Prisma } from '@prisma/client';
import { PrismaFixedRouteRepository } from './prisma-fixed-route.repository';

const ORG = 'org-1';

function makeRepository() {
  const routeTemplate = { findMany: jest.fn().mockResolvedValue([]) };
  const queryRaw = jest.fn().mockResolvedValue([]);
  const prisma = { routeTemplate, $queryRaw: queryRaw };
  const repository = new PrismaFixedRouteRepository(prisma as never);
  return { repository, routeTemplate, queryRaw };
}

function sqlOf(call: unknown[]): Prisma.Sql {
  return call[0] as Prisma.Sql;
}

describe('PrismaFixedRouteRepository.findAll', () => {
  it('joins vehicles, drivers, disposal sites, stops and crew for the search', async () => {
    const { repository, queryRaw, routeTemplate } = makeRepository();
    queryRaw.mockResolvedValue([{ id: 'route-1' }]);

    await repository.findAll(ORG, { search: 'abc' });

    const sql = sqlOf(queryRaw.mock.calls[0] as unknown[]);
    expect(sql.sql).toContain('LEFT JOIN vehicles v ON v.id = fr.vehicle_id');
    expect(sql.sql).toContain('LEFT JOIN drivers d ON d.id = fr.driver_id');
    expect(sql.sql).toContain(
      'LEFT JOIN locations ds ON ds.id = fr.disposal_site_id',
    );
    expect(sql.sql).toContain(
      'LEFT JOIN route_template_stops s ON s.route_template_id = fr.id',
    );
    expect(sql.sql).toContain(
      'LEFT JOIN route_template_crew_members cm ON cm.route_template_id = fr.id',
    );
    expect(sql.sql).toContain('SELECT DISTINCT fr.id');
    expect(sql.sql).toContain('f_unaccent');
    expect(sql.values).toEqual(expect.arrayContaining([ORG, '%abc%']));
    expect(routeTemplate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { in: ['route-1'] } }),
      }),
    );
  });

  it('keeps the existing filters on the hydrated query', async () => {
    const { repository, queryRaw, routeTemplate } = makeRepository();
    queryRaw.mockResolvedValue([{ id: 'route-1' }]);

    await repository.findAll(ORG, {
      search: 'abc',
      vehicleId: 'veh-1',
      weekday: 'Lun',
      driverId: 'drv-1',
    });

    expect(routeTemplate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          vehicleId: 'veh-1',
          driverId: 'drv-1',
          weekdays: { has: 'Lun' },
        }),
      }),
    );
  });

  it('matches the stops of the clients resolved by the client directory', async () => {
    const { repository, queryRaw } = makeRepository();
    queryRaw.mockResolvedValue([{ id: 'route-1' }]);

    await repository.findAll(ORG, {
      search: 'acme',
      clientIds: ['cli-1', 'cli-2'],
    });

    const sql = sqlOf(queryRaw.mock.calls[0] as unknown[]);
    expect(sql.sql).toContain('s.client_id::text IN');
    expect(sql.values).toEqual(expect.arrayContaining(['cli-1', 'cli-2']));
  });

  it('does not run the search query when there is no search', async () => {
    const { repository, queryRaw, routeTemplate } = makeRepository();

    await repository.findAll(ORG, { vehicleId: 'veh-1' });

    expect(queryRaw).not.toHaveBeenCalled();
    expect(routeTemplate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: undefined }),
      }),
    );
  });

  it('returns an empty list without hydrating when the search has no matches', async () => {
    const { repository, queryRaw, routeTemplate } = makeRepository();
    queryRaw.mockResolvedValue([]);

    await expect(repository.findAll(ORG, { search: 'zzz' })).resolves.toEqual(
      [],
    );
    expect(routeTemplate.findMany).not.toHaveBeenCalled();
  });
});
