import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { CreateParameter, UpdateParameter } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { Parameter } from '../../domain/entities/parameter.entity';
import {
  ParameterFilter,
  ParameterListQuery,
  ParameterPage,
  ParameterRepositoryPort,
} from '../../domain/ports/parameter.repository.port';

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function orderBy(
  sort: ParameterFilter['sort'],
): Prisma.ParameterOrderByWithRelationInput[] {
  return sort === 'name'
    ? [{ name: 'asc' }, { id: 'asc' }]
    : [{ createdAt: 'asc' }, { id: 'asc' }];
}

@Injectable()
export class PrismaParameterRepository implements ParameterRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: CreateParameter): Promise<Parameter> {
    return this.prisma.parameter.create({
      data: {
        parameterTypeId: dto.parameterTypeId,
        organizationId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        active: dto.active,
        attributes: dto.attributes as Prisma.InputJsonValue,
      },
    }) as unknown as Promise<Parameter>;
  }

  findAll(
    organizationId: string,
    parameterTypeId?: string,
  ): Promise<Parameter[]> {
    return this.prisma.parameter.findMany({
      where: {
        organizationId,
        deletedAt: null,
        ...(parameterTypeId ? { parameterTypeId } : {}),
      },
      orderBy: { createdAt: 'asc' },
    }) as unknown as Promise<Parameter[]>;
  }

  findFiltered(
    organizationId: string,
    filter: ParameterFilter,
  ): Promise<Parameter[]> {
    return this.query(organizationId, filter).then((page) => page.items);
  }

  findAllPage(
    organizationId: string,
    query: ParameterListQuery,
  ): Promise<ParameterPage> {
    return this.query(organizationId, query, query.limit, query.offset ?? 0);
  }

  private async query(
    organizationId: string,
    filter: ParameterFilter,
    limit?: number,
    offset = 0,
  ): Promise<ParameterPage> {
    if (filter.search) {
      return this.searchPage(organizationId, filter, limit, offset);
    }
    const where: Prisma.ParameterWhereInput = {
      organizationId,
      deletedAt: null,
      ...(filter.parameterTypeId
        ? { parameterTypeId: filter.parameterTypeId }
        : {}),
      ...(filter.active !== undefined ? { active: filter.active } : {}),
      ...(filter.ids ? { id: { in: filter.ids } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.parameter.findMany({
        where,
        orderBy: orderBy(filter.sort),
        ...(limit !== undefined ? { take: limit, skip: offset } : {}),
      }),
      limit !== undefined
        ? this.prisma.parameter.count({ where })
        : Promise.resolve(0),
    ]);
    return {
      items: items as unknown as Parameter[],
      total: limit !== undefined ? total : items.length,
    };
  }

  private async searchPage(
    organizationId: string,
    filter: ParameterFilter,
    limit: number | undefined,
    offset: number,
  ): Promise<ParameterPage> {
    const pattern = `%${escapeLike(filter.search!)}%`;
    const conditions = [
      Prisma.sql`organization_id = ${organizationId}::uuid`,
      Prisma.sql`deleted_at IS NULL`,
      Prisma.sql`(f_unaccent(name) ILIKE f_unaccent(${pattern}) OR f_unaccent(code) ILIKE f_unaccent(${pattern}))`,
    ];
    if (filter.parameterTypeId) {
      conditions.push(
        Prisma.sql`parameter_type_id = ${filter.parameterTypeId}::uuid`,
      );
    }
    if (filter.active !== undefined) {
      conditions.push(Prisma.sql`active = ${filter.active}`);
    }
    if (filter.ids) {
      conditions.push(
        filter.ids.length > 0
          ? Prisma.sql`id IN (${Prisma.join(filter.ids.map((id) => Prisma.sql`${id}::uuid`))})`
          : Prisma.sql`FALSE`,
      );
    }
    const where = Prisma.join(conditions, ' AND ');
    const order =
      filter.sort === 'name'
        ? Prisma.sql`f_unaccent(name) ASC, id ASC`
        : Prisma.sql`created_at ASC, id ASC`;
    const paging =
      limit !== undefined
        ? Prisma.sql`LIMIT ${limit} OFFSET ${offset}`
        : Prisma.empty;
    const [rows, counts] = await Promise.all([
      this.prisma.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT id FROM parameters WHERE ${where} ORDER BY ${order} ${paging}`,
      ),
      this.prisma.$queryRaw<{ total: bigint }[]>(
        Prisma.sql`SELECT COUNT(*) AS total FROM parameters WHERE ${where}`,
      ),
    ]);
    const ids = rows.map((row) => row.id);
    const found = ids.length
      ? await this.prisma.parameter.findMany({ where: { id: { in: ids } } })
      : [];
    const byId = new Map(found.map((parameter) => [parameter.id, parameter]));
    const items = ids
      .map((id) => byId.get(id))
      .filter((parameter): parameter is (typeof found)[number] => !!parameter);
    return {
      items: items as unknown as Parameter[],
      total: Number(counts[0]?.total ?? 0),
    };
  }

  findAllByTypeIds(
    organizationId: string,
    parameterTypeIds: string[],
  ): Promise<Parameter[]> {
    if (parameterTypeIds.length === 0) return Promise.resolve([]);
    return this.prisma.parameter.findMany({
      where: {
        organizationId,
        deletedAt: null,
        parameterTypeId: { in: parameterTypeIds },
      },
      orderBy: { createdAt: 'asc' },
    }) as unknown as Promise<Parameter[]>;
  }

  findById(id: string): Promise<Parameter | null> {
    return this.prisma.parameter.findUnique({
      where: { id, deletedAt: null },
    }) as unknown as Promise<Parameter | null>;
  }

  findByCode(
    organizationId: string,
    parameterTypeId: string,
    code: string,
  ): Promise<Parameter | null> {
    return this.prisma.parameter.findFirst({
      where: { organizationId, parameterTypeId, code, deletedAt: null },
    }) as unknown as Promise<Parameter | null>;
  }

  update(id: string, dto: UpdateParameter): Promise<Parameter> {
    return this.prisma.parameter.update({
      where: { id },
      data: {
        parameterTypeId: dto.parameterTypeId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        active: dto.active,
        attributes: dto.attributes as Prisma.InputJsonValue | undefined,
      },
    }) as unknown as Promise<Parameter>;
  }

  remove(id: string): Promise<Parameter> {
    return this.prisma.parameter.update({
      where: { id },
      data: { deletedAt: new Date() },
    }) as unknown as Promise<Parameter>;
  }
}
