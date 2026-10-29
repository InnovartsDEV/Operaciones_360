import { NotFoundException } from '@nestjs/common';
import { parameterListQuerySchema } from '@repo/shared';
import type { ParameterRepositoryPort } from '../domain/ports/parameter.repository.port';
import type { ParameterTypeRepositoryPort } from '../domain/ports/parameter-type.repository.port';
import { ParametersService } from './parameters.service';

const ORG = 'org-1';
const TYPE_ID = '0190a000-0000-7000-8000-0000000000a1';
const PARAM_ID = '0190a000-0000-7000-8000-0000000000b1';

function makeService(options: { typeFound?: boolean } = {}) {
  const repository = {
    findFiltered: jest.fn().mockResolvedValue([{ id: 'p-1' }]),
    findAllPage: jest.fn().mockResolvedValue({ items: [], total: 0 }),
  };
  const typeRepository = {
    findByCode: jest
      .fn()
      .mockResolvedValue(options.typeFound === false ? null : { id: TYPE_ID }),
  };
  const service = new ParametersService(
    repository as unknown as ParameterRepositoryPort,
    typeRepository as unknown as ParameterTypeRepositoryPort,
  );
  return { service, repository, typeRepository };
}

function parse(query: Record<string, string>) {
  return parameterListQuerySchema.parse(query);
}

describe('ParametersService.list', () => {
  it('returns the filtered array when there is no pagination', async () => {
    const { service, repository } = makeService();

    const result = await service.list(
      ORG,
      parse({ parameterTypeId: TYPE_ID, active: 'true' }),
    );

    expect(result).toEqual([{ id: 'p-1' }]);
    expect(repository.findFiltered).toHaveBeenCalledWith(ORG, {
      parameterTypeId: TYPE_ID,
      active: true,
      search: undefined,
      ids: undefined,
      sort: undefined,
    });
    expect(repository.findAllPage).not.toHaveBeenCalled();
  });

  it('resolves the parameter type by code', async () => {
    const { service, repository, typeRepository } = makeService();

    await service.list(ORG, parse({ parameterTypeCode: 'TIPO_RESIDUO' }));

    expect(typeRepository.findByCode).toHaveBeenCalledWith(ORG, 'TIPO_RESIDUO');
    expect(repository.findFiltered).toHaveBeenCalledWith(
      ORG,
      expect.objectContaining({ parameterTypeId: TYPE_ID }),
    );
  });

  it('throws NotFound when the type code does not exist', async () => {
    const { service, repository } = makeService({ typeFound: false });

    await expect(
      service.list(ORG, parse({ parameterTypeCode: 'NOPE' })),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.findFiltered).not.toHaveBeenCalled();
  });

  it('paginates with search, ids and sort when limit or offset are given', async () => {
    const { service, repository } = makeService();

    await service.list(
      ORG,
      parse({
        parameterTypeId: TYPE_ID,
        search: ' organico ',
        ids: PARAM_ID,
        sort: 'name',
        limit: '25',
        offset: '50',
      }),
    );

    expect(repository.findAllPage).toHaveBeenCalledWith(ORG, {
      parameterTypeId: TYPE_ID,
      active: undefined,
      search: 'organico',
      ids: [PARAM_ID],
      sort: 'name',
      limit: 25,
      offset: 50,
    });
  });

  it('defaults the page size and offset', async () => {
    const { service, repository } = makeService();

    await service.list(ORG, parse({ parameterTypeId: TYPE_ID, offset: '0' }));

    expect(repository.findAllPage).toHaveBeenCalledWith(
      ORG,
      expect.objectContaining({ limit: 50, offset: 0 }),
    );
  });
});

describe('parameterListQuerySchema', () => {
  it('rejects a limit above the maximum and invalid ids', () => {
    expect(parameterListQuerySchema.safeParse({ limit: '501' }).success).toBe(
      false,
    );
    expect(parameterListQuerySchema.safeParse({ limit: '500' }).success).toBe(
      true,
    );
    expect(
      parameterListQuerySchema.safeParse({ ids: 'not-a-uuid' }).success,
    ).toBe(false);
  });

  it('rejects sending both the type id and the type code', () => {
    expect(
      parameterListQuerySchema.safeParse({
        parameterTypeId: TYPE_ID,
        parameterTypeCode: 'TIPO_RESIDUO',
      }).success,
    ).toBe(false);
  });

  it('parses comma separated ids and boolean strings', () => {
    const parsed = parse({
      ids: `${PARAM_ID}, ${TYPE_ID}`,
      active: 'false',
    });

    expect(parsed.ids).toEqual([PARAM_ID, TYPE_ID]);
    expect(parsed.active).toBe(false);
  });
});
