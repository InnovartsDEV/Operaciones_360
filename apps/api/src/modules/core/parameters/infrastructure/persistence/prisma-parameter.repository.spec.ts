import type { Prisma } from '@prisma/client';
import { PrismaParameterRepository } from './prisma-parameter.repository';

const ORG = 'org-1';
const TYPE_ID = '0190a000-0000-7000-8000-0000000000a1';
const ID_A = '0190a000-0000-7000-8000-0000000000b1';
const ID_B = '0190a000-0000-7000-8000-0000000000b2';

function makePrisma() {
  const parameter = {
    findMany: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
  };
  const queryRaw = jest.fn();
  const prisma = { parameter, $queryRaw: queryRaw };
  const repository = new PrismaParameterRepository(prisma as never);
  return { repository, parameter, queryRaw };
}

function sqlOf(call: unknown[]): Prisma.Sql {
  return call[0] as Prisma.Sql;
}

describe('PrismaParameterRepository filters', () => {
  it('uses Prisma with type, active, ids and name sort when there is no search', async () => {
    const { repository, parameter, queryRaw } = makePrisma();
    parameter.findMany.mockResolvedValue([{ id: ID_A }]);
    parameter.count.mockResolvedValue(3);

    const page = await repository.findAllPage(ORG, {
      parameterTypeId: TYPE_ID,
      active: true,
      ids: [ID_A],
      sort: 'name',
      limit: 10,
      offset: 20,
    });

    expect(queryRaw).not.toHaveBeenCalled();
    expect(parameter.findMany).toHaveBeenCalledWith({
      where: {
        organizationId: ORG,
        deletedAt: null,
        parameterTypeId: TYPE_ID,
        active: true,
        id: { in: [ID_A] },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: 10,
      skip: 20,
    });
    expect(page).toEqual({ items: [{ id: ID_A }], total: 3 });
  });

  it('keeps the creation order and skips the count without pagination', async () => {
    const { repository, parameter } = makePrisma();
    parameter.findMany.mockResolvedValue([{ id: ID_A }, { id: ID_B }]);

    const items = await repository.findFiltered(ORG, {
      parameterTypeId: TYPE_ID,
    });

    expect(items).toHaveLength(2);
    expect(parameter.count).not.toHaveBeenCalled();
    expect(parameter.findMany).toHaveBeenCalledWith({
      where: {
        organizationId: ORG,
        deletedAt: null,
        parameterTypeId: TYPE_ID,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  });

  it('searches without accents through f_unaccent and keeps the ranked order', async () => {
    const { repository, parameter, queryRaw } = makePrisma();
    queryRaw
      .mockResolvedValueOnce([{ id: ID_B }, { id: ID_A }])
      .mockResolvedValueOnce([{ total: BigInt(7) }]);
    parameter.findMany.mockResolvedValue([{ id: ID_A }, { id: ID_B }]);

    const page = await repository.findAllPage(ORG, {
      parameterTypeId: TYPE_ID,
      search: 'organ_ico%',
      active: true,
      sort: 'name',
      limit: 5,
      offset: 10,
    });

    const listSql = sqlOf(queryRaw.mock.calls[0] as unknown[]);
    expect(listSql.sql).toContain('f_unaccent(name) ILIKE f_unaccent(');
    expect(listSql.sql).toContain('parameter_type_id =');
    expect(listSql.sql).toContain('active =');
    expect(listSql.sql).toContain('ORDER BY f_unaccent(name) ASC');
    expect(listSql.sql).toContain('LIMIT');
    expect(listSql.values).toContain('%organ\\_ico\\%%');
    expect(listSql.values).toContain(ORG);
    const countSql = sqlOf(queryRaw.mock.calls[1] as unknown[]);
    expect(countSql.sql).toContain('COUNT(*)');
    expect(countSql.sql).not.toContain('LIMIT');
    expect(page.items.map((item) => item.id)).toEqual([ID_B, ID_A]);
    expect(page.total).toBe(7);
  });

  it('does not query the parameters again when the search has no matches', async () => {
    const { repository, parameter, queryRaw } = makePrisma();
    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: BigInt(0) }]);

    const page = await repository.findFiltered(ORG, { search: 'zzz' });

    expect(parameter.findMany).not.toHaveBeenCalled();
    expect(page).toEqual([]);
  });

  it('matches nothing when a search is combined with an empty id list', async () => {
    const { repository, queryRaw } = makePrisma();
    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: BigInt(0) }]);

    await repository.findFiltered(ORG, { search: 'a', ids: [] });

    expect(sqlOf(queryRaw.mock.calls[0] as unknown[]).sql).toContain('FALSE');
  });
});
