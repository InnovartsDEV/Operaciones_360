import { STANDARD_CATALOGS, WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { ensureStandardCatalogs } from './standard-catalogs';

function makePrisma(
  existing: Record<string, { code: string; name: string }[]>,
) {
  const createMany = jest.fn().mockResolvedValue({ count: 0 });
  const prisma = {
    parameterType: {
      findFirst: jest.fn(({ where }: { where: { code: string } }) =>
        Promise.resolve({ id: `type-${where.code}` }),
      ),
    },
    parameter: {
      findMany: jest.fn(({ where }: { where: { parameterTypeId: string } }) =>
        Promise.resolve(
          existing[where.parameterTypeId.replace('type-', '')] ?? [],
        ),
      ),
      createMany,
    },
  };
  return { prisma, createMany };
}

describe('ensureStandardCatalogs', () => {
  it('creates every standard value for an empty organization', async () => {
    const { prisma, createMany } = makePrisma({});

    const result = await ensureStandardCatalogs(prisma as never, 'org-1');

    expect(createMany).toHaveBeenCalledTimes(STANDARD_CATALOGS.length);
    expect(result.created.map((c) => c.typeCode)).toEqual(
      STANDARD_CATALOGS.map((c) => c.typeCode),
    );
    const units = (
      createMany.mock.calls as [
        { data: { code: string; attributes: unknown }[] },
      ][]
    )
      .flatMap(([args]) => args.data)
      .find((row) => row.code === 'TON');
    expect(units?.attributes).toEqual({ factor_conversion: 1000 });
  });

  it('keeps existing values and only adds the missing ones, matching by code or name', async () => {
    const { prisma, createMany } = makePrisma({
      [WASTE_REQUEST_CATALOG_CODES.documentType]: [
        { code: 'CC', name: 'Cédula' },
        { code: 'OTRO', name: 'nit' },
      ],
    });

    const result = await ensureStandardCatalogs(prisma as never, 'org-1');

    const documents = result.created.find(
      (c) => c.typeCode === WASTE_REQUEST_CATALOG_CODES.documentType,
    );
    expect(documents?.codes).toEqual(['CE', 'PP', 'TI']);
    expect(createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ organizationId: 'org-1', code: 'CE' }),
      ]) as unknown,
    });
  });

  it('skips a catalog whose system type does not exist', async () => {
    const { prisma, createMany } = makePrisma({});
    prisma.parameterType.findFirst.mockResolvedValue(null as never);

    const result = await ensureStandardCatalogs(prisma as never, 'org-1');

    expect(result.created).toEqual([]);
    expect(createMany).not.toHaveBeenCalled();
  });
});
