import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  AXLE_CONFIGURATION_DUPLICATE_MESSAGE,
  WASTE_REQUEST_CATALOG_CODES,
  type AxleConfiguration,
  type CreateAxleConfiguration,
  type UpdateAxleConfiguration,
} from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import {
  AxleConfigurationListFilters,
  AxleConfigurationPage,
  AxleConfigurationRepositoryPort,
} from '../../domain/ports/axle-configuration.repository.port';

const INCLUDE = {
  vehicleType: { select: { id: true, code: true, name: true } },
} satisfies Prisma.AxleConfigurationInclude;

type AxleRow = Prisma.AxleConfigurationGetPayload<{
  include: typeof INCLUDE;
}>;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function toNumber(value: Prisma.Decimal | null): number | null {
  return value === null ? null : Number(value);
}

function toEntity(row: AxleRow): AxleConfiguration {
  return {
    id: row.id,
    organizationId: row.organizationId,
    vehicleTypeId: row.vehicleTypeId,
    vehicleType: row.vehicleType,
    designacion: row.designacion,
    numeroEjes: row.numeroEjes,
    pesoMaximoKg: toNumber(row.pesoMaximoKg),
    toleranciaPositivaPct: toNumber(row.toleranciaPositivaPct),
    active: row.active,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class PrismaAxleConfigurationRepository implements AxleConfigurationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    organizationId: string,
    dto: CreateAxleConfiguration,
  ): Promise<AxleConfiguration> {
    try {
      const row = await this.prisma.axleConfiguration.create({
        data: {
          organizationId,
          vehicleTypeId: dto.vehicleTypeId,
          designacion: dto.designacion,
          numeroEjes: dto.numeroEjes,
          pesoMaximoKg: dto.pesoMaximoKg,
          toleranciaPositivaPct: dto.toleranciaPositivaPct,
          active: dto.active,
        },
        include: INCLUDE,
      });
      return toEntity(row);
    } catch (error) {
      throw this.translate(error);
    }
  }

  async findPage(
    organizationId: string,
    filters: AxleConfigurationListFilters,
  ): Promise<AxleConfigurationPage> {
    if (filters.search) {
      return this.searchPage(organizationId, filters);
    }
    const where: Prisma.AxleConfigurationWhereInput = {
      organizationId,
      deletedAt: null,
      ...(filters.vehicleTypeId
        ? { vehicleTypeId: filters.vehicleTypeId }
        : {}),
      ...(filters.active === undefined ? {} : { active: filters.active }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.axleConfiguration.findMany({
        where,
        include: INCLUDE,
        orderBy:
          filters.sort === 'designacion'
            ? [{ designacion: 'asc' }, { id: 'asc' }]
            : [{ createdAt: 'asc' }, { id: 'asc' }],
        take: filters.limit,
        skip: filters.offset,
      }),
      this.prisma.axleConfiguration.count({ where }),
    ]);
    return { items: rows.map(toEntity), total };
  }

  private async searchPage(
    organizationId: string,
    filters: AxleConfigurationListFilters,
  ): Promise<AxleConfigurationPage> {
    const pattern = `%${escapeLike(filters.search!)}%`;
    const conditions = [
      Prisma.sql`c.organization_id = ${organizationId}::uuid`,
      Prisma.sql`c.deleted_at IS NULL`,
      Prisma.sql`(f_unaccent(c.designation) ILIKE f_unaccent(${pattern}) OR f_unaccent(p.name) ILIKE f_unaccent(${pattern}))`,
    ];
    if (filters.vehicleTypeId) {
      conditions.push(
        Prisma.sql`c.vehicle_type_id = ${filters.vehicleTypeId}::uuid`,
      );
    }
    if (filters.active !== undefined) {
      conditions.push(Prisma.sql`c.active = ${filters.active}`);
    }
    const where = Prisma.join(conditions, ' AND ');
    const order =
      filters.sort === 'designacion'
        ? Prisma.sql`f_unaccent(c.designation) ASC, c.id ASC`
        : Prisma.sql`c.created_at ASC, c.id ASC`;
    const [rows, counts] = await Promise.all([
      this.prisma.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT c.id FROM axle_configurations c JOIN parameters p ON p.id = c.vehicle_type_id WHERE ${where} ORDER BY ${order} LIMIT ${filters.limit} OFFSET ${filters.offset}`,
      ),
      this.prisma.$queryRaw<{ total: bigint }[]>(
        Prisma.sql`SELECT COUNT(*) AS total FROM axle_configurations c JOIN parameters p ON p.id = c.vehicle_type_id WHERE ${where}`,
      ),
    ]);
    const ids = rows.map((row) => row.id);
    const found = ids.length
      ? await this.prisma.axleConfiguration.findMany({
          where: { id: { in: ids } },
          include: INCLUDE,
        })
      : [];
    const byId = new Map(found.map((row) => [row.id, row]));
    const items = ids
      .map((id) => byId.get(id))
      .filter((row): row is AxleRow => !!row)
      .map(toEntity);
    return { items, total: Number(counts[0]?.total ?? 0) };
  }

  async findById(
    organizationId: string,
    id: string,
  ): Promise<AxleConfiguration | null> {
    const row = await this.prisma.axleConfiguration.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: INCLUDE,
    });
    return row ? toEntity(row) : null;
  }

  async findByIds(
    organizationId: string,
    ids: string[],
  ): Promise<AxleConfiguration[]> {
    const rows = await this.prisma.axleConfiguration.findMany({
      where: { organizationId, id: { in: ids }, deletedAt: null },
      include: INCLUDE,
      orderBy: [{ designacion: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toEntity);
  }

  async findActive(
    organizationId: string,
    vehicleTypeId?: string,
  ): Promise<AxleConfiguration[]> {
    const rows = await this.prisma.axleConfiguration.findMany({
      where: {
        organizationId,
        active: true,
        deletedAt: null,
        ...(vehicleTypeId ? { vehicleTypeId } : {}),
      },
      include: INCLUDE,
      orderBy: [{ designacion: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toEntity);
  }

  async findByDesignacion(
    vehicleTypeId: string,
    designacion: string,
  ): Promise<AxleConfiguration | null> {
    const row = await this.prisma.axleConfiguration.findFirst({
      where: { vehicleTypeId, designacion, deletedAt: null },
      include: INCLUDE,
    });
    return row ? toEntity(row) : null;
  }

  async update(
    id: string,
    dto: UpdateAxleConfiguration,
  ): Promise<AxleConfiguration> {
    try {
      const row = await this.prisma.axleConfiguration.update({
        where: { id },
        data: {
          vehicleTypeId: dto.vehicleTypeId,
          designacion: dto.designacion,
          numeroEjes: dto.numeroEjes,
          pesoMaximoKg: dto.pesoMaximoKg,
          toleranciaPositivaPct: dto.toleranciaPositivaPct,
          active: dto.active,
        },
        include: INCLUDE,
      });
      return toEntity(row);
    } catch (error) {
      throw this.translate(error);
    }
  }

  async setActive(id: string, active: boolean): Promise<AxleConfiguration> {
    const row = await this.prisma.axleConfiguration.update({
      where: { id },
      data: { active },
      include: INCLUDE,
    });
    return toEntity(row);
  }

  async remove(id: string): Promise<AxleConfiguration> {
    const row = await this.prisma.axleConfiguration.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: INCLUDE,
    });
    return toEntity(row);
  }

  async isVehicleType(
    organizationId: string,
    parameterId: string,
  ): Promise<boolean> {
    const count = await this.prisma.parameter.count({
      where: {
        id: parameterId,
        organizationId,
        deletedAt: null,
        parameterType: { code: WASTE_REQUEST_CATALOG_CODES.vehicleType },
      },
    });
    return count > 0;
  }

  async countReferences(id: string): Promise<number> {
    const counts = await Promise.all([
      this.prisma.vehicle.count({
        where: { axleConfigurationId: id, deletedAt: null },
      }),
      this.prisma.orderTransport.count({
        where: { axleConfigurationId: id },
      }),
    ]);
    return counts.reduce((total, count) => total + count, 0);
  }

  private translate(error: unknown): unknown {
    if (isUniqueViolation(error)) {
      return new ConflictException(AXLE_CONFIGURATION_DUPLICATE_MESSAGE);
    }
    return error;
  }
}
