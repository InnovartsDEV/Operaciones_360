import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  WASTE_REQUEST_CATALOG_CODES,
  type CreateWasteType,
  type UpdateWasteType,
  type WasteTypeListQuery,
} from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  WITH_WASTE_PROFILE,
  createWasteProfile,
  updateWasteProfile,
  withWasteFlags,
} from '../../../../../lib/item-type-waste-profile';
import { WasteTypeEntity } from '../../domain/entities/waste-type.entity';
import {
  WasteTypePage,
  WasteTypeRepositoryPort,
} from '../../domain/ports/waste-type.repository.port';

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

@Injectable()
export class PrismaWasteTypeRepository implements WasteTypeRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    organizationId: string,
    dto: CreateWasteType,
  ): Promise<WasteTypeEntity> {
    const row = await this.prisma.itemType.create({
      data: {
        organizationId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        defaultMeasurementUnitId: dto.defaultMeasurementUnitId,
        lockMeasurementUnit: dto.lockMeasurementUnit,
        active: dto.active,
        wasteProfile: createWasteProfile(dto),
      },
      include: WITH_WASTE_PROFILE,
    });
    return withWasteFlags(row);
  }

  async findPage(
    organizationId: string,
    query: WasteTypeListQuery,
  ): Promise<WasteTypePage> {
    if (query.search) {
      return this.searchPage(organizationId, query);
    }
    const where: Prisma.ItemTypeWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.active === undefined ? {} : { active: query.active }),
    };
    const [items, total] = await Promise.all([
      this.prisma.itemType.findMany({
        where,
        include: WITH_WASTE_PROFILE,
        orderBy:
          query.sort === 'name'
            ? [{ name: 'asc' }, { id: 'asc' }]
            : [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.itemType.count({ where }),
    ]);
    return { items: items.map(withWasteFlags), total };
  }

  private async searchPage(
    organizationId: string,
    query: WasteTypeListQuery,
  ): Promise<WasteTypePage> {
    const pattern = `%${escapeLike(query.search!)}%`;
    const conditions = [
      Prisma.sql`organization_id = ${organizationId}::uuid`,
      Prisma.sql`deleted_at IS NULL`,
      Prisma.sql`(f_unaccent(name) ILIKE f_unaccent(${pattern}) OR f_unaccent(code) ILIKE f_unaccent(${pattern}))`,
    ];
    if (query.active !== undefined) {
      conditions.push(Prisma.sql`active = ${query.active}`);
    }
    const where = Prisma.join(conditions, ' AND ');
    const order =
      query.sort === 'name'
        ? Prisma.sql`f_unaccent(name) ASC, id ASC`
        : Prisma.sql`created_at ASC, id ASC`;
    const [rows, counts] = await Promise.all([
      this.prisma.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT id FROM item_types WHERE ${where} ORDER BY ${order} LIMIT ${query.limit} OFFSET ${query.offset}`,
      ),
      this.prisma.$queryRaw<{ total: bigint }[]>(
        Prisma.sql`SELECT COUNT(*) AS total FROM item_types WHERE ${where}`,
      ),
    ]);
    const ids = rows.map((row) => row.id);
    const found = ids.length
      ? await this.prisma.itemType.findMany({
          where: { id: { in: ids } },
          include: WITH_WASTE_PROFILE,
        })
      : [];
    const byId = new Map(found.map((wasteType) => [wasteType.id, wasteType]));
    const items = ids
      .map((id) => byId.get(id))
      .filter((wasteType): wasteType is (typeof found)[number] => !!wasteType)
      .map(withWasteFlags);
    return { items, total: Number(counts[0]?.total ?? 0) };
  }

  async findById(id: string): Promise<WasteTypeEntity | null> {
    const row = await this.prisma.itemType.findFirst({
      where: { id, deletedAt: null },
      include: WITH_WASTE_PROFILE,
    });
    return row ? withWasteFlags(row) : null;
  }

  async findManyByIds(
    organizationId: string,
    ids: string[],
  ): Promise<WasteTypeEntity[]> {
    const rows = await this.prisma.itemType.findMany({
      where: { organizationId, id: { in: ids }, deletedAt: null },
      include: WITH_WASTE_PROFILE,
      orderBy: { name: 'asc' },
    });
    return rows.map(withWasteFlags);
  }

  async findByCode(
    organizationId: string,
    code: string,
  ): Promise<WasteTypeEntity | null> {
    const row = await this.prisma.itemType.findFirst({
      where: { organizationId, code, deletedAt: null },
      include: WITH_WASTE_PROFILE,
    });
    return row ? withWasteFlags(row) : null;
  }

  async update(id: string, dto: UpdateWasteType): Promise<WasteTypeEntity> {
    const profile = await this.prisma.itemTypeWasteProfile.findUnique({
      where: { itemTypeId: id },
      select: { itemTypeId: true },
    });
    const row = await this.prisma.itemType.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        defaultMeasurementUnitId: dto.defaultMeasurementUnitId,
        lockMeasurementUnit: dto.lockMeasurementUnit,
        active: dto.active,
        wasteProfile: updateWasteProfile(dto, profile !== null),
      },
      include: WITH_WASTE_PROFILE,
    });
    return withWasteFlags(row);
  }

  async remove(id: string): Promise<WasteTypeEntity> {
    const row = await this.prisma.itemType.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: WITH_WASTE_PROFILE,
    });
    return withWasteFlags(row);
  }

  async isMeasurementUnit(
    organizationId: string,
    parameterId: string,
  ): Promise<boolean> {
    const count = await this.prisma.parameter.count({
      where: {
        id: parameterId,
        organizationId,
        deletedAt: null,
        parameterType: { code: WASTE_REQUEST_CATALOG_CODES.measurementUnit },
      },
    });
    return count > 0;
  }

  async findKgUnitId(organizationId: string): Promise<string | null> {
    const unit = await this.prisma.parameter.findFirst({
      where: {
        organizationId,
        code: 'KG',
        deletedAt: null,
        parameterType: { code: WASTE_REQUEST_CATALOG_CODES.measurementUnit },
      },
      select: { id: true },
    });
    return unit?.id ?? null;
  }

  async countReferences(id: string): Promise<number> {
    const counts = await Promise.all([
      this.prisma.tratamientoTipoResiduo.count({ where: { wasteTypeId: id } }),
      this.prisma.tariff.count({ where: { wasteTypeId: id } }),
      this.prisma.tarifaResiduo.count({ where: { wasteTypeId: id } }),
      this.prisma.wasteRequestItem.count({ where: { wasteTypeId: id } }),
      this.prisma.fixedRouteStopWasteType.count({
        where: { wasteTypeId: id },
      }),
      this.prisma.scheduledServiceWasteType.count({
        where: { wasteTypeId: id },
      }),
      this.prisma.scheduledServiceDischarge.count({
        where: { wasteTypeId: id },
      }),
      this.prisma.disposalTripEntry.count({ where: { wasteTypeId: id } }),
    ]);
    return counts.reduce((total, count) => total + count, 0);
  }
}
