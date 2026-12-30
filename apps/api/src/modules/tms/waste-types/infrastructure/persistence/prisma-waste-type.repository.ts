import { Inject, Injectable, Optional } from '@nestjs/common';
import { Prisma, type ItemType as PrismaItemType } from '@prisma/client';
import {
  WASTE_REQUEST_CATALOG_CODES,
  type CreateWasteType,
  type UpdateWasteType,
  type WasteTypeListQuery,
} from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { omitKeys } from '../../../../../common/extension/omit-keys';
import {
  ITEM_EXTENSION,
  type ItemExtensionPort,
} from '../../domain/ports/item-extension.port';
import { NEUTRAL_ITEM_EXTENSION } from '../../domain/neutral-item-extension';
import { WasteTypeEntity } from '../../domain/entities/waste-type.entity';
import {
  WasteTypePage,
  WasteTypeRepositoryPort,
} from '../../domain/ports/waste-type.repository.port';

type ItemTypeInclude = Record<never, never>;

function toWasteType(
  row: PrismaItemType,
  extension: ItemExtensionPort,
): WasteTypeEntity {
  return { ...omitKeys(row, extension.keys), ...extension.fields(row) };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

@Injectable()
export class PrismaWasteTypeRepository implements WasteTypeRepositoryPort {
  private readonly extension: ItemExtensionPort;
  private readonly include: ItemTypeInclude;

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(ITEM_EXTENSION)
    extension?: ItemExtensionPort,
  ) {
    this.extension = extension ?? NEUTRAL_ITEM_EXTENSION;
    this.include = this.extension.include as ItemTypeInclude;
  }

  private toEntity = (row: PrismaItemType): WasteTypeEntity =>
    toWasteType(row, this.extension);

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
        ...this.extension.create(dto),
      },
      include: this.include,
    });
    return this.toEntity(row);
  }

  private profileConditions(query: WasteTypeListQuery): Prisma.ItemTypeWhereInput[] {
    const conditions: Prisma.ItemTypeWhereInput[] = [];
    const profile: Prisma.ItemTypeWasteProfileWhereInput = {};
    if (query.respelCode) {
      profile.respelCode = { contains: query.respelCode, mode: 'insensitive' };
    }
    if (query.classification === 'RESPEL') {
      profile.hazardous = true;
    } else if (query.classification === 'ORDINARIO') {
      profile.ordinary = true;
    }
    if (Object.keys(profile).length > 0) {
      conditions.push({ wasteProfile: { is: profile } });
    }
    if (query.classification === 'UNCLASSIFIED') {
      conditions.push({
        OR: [
          { wasteProfile: { is: null } },
          { wasteProfile: { is: { AND: [{ hazardous: false }, { ordinary: false }] } } },
        ],
      });
    }
    return conditions;
  }

  async findPage(
    organizationId: string,
    query: WasteTypeListQuery,
  ): Promise<WasteTypePage> {
    if (query.search || query.respelCode || query.classification) {
      return this.searchPage(organizationId, query);
    }
    const profileConditions = this.profileConditions(query);
    const where: Prisma.ItemTypeWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.active === undefined ? {} : { active: query.active }),
      ...(profileConditions.length > 0 ? { AND: profileConditions } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.itemType.findMany({
        where,
        include: this.include,
        orderBy:
          query.sort === 'name'
            ? [{ name: 'asc' }, { id: 'asc' }]
            : [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.itemType.count({ where }),
    ]);
    return { items: items.map(this.toEntity), total };
  }

  private async searchPage(
    organizationId: string,
    query: WasteTypeListQuery,
  ): Promise<WasteTypePage> {
    const conditions = [
      Prisma.sql`organization_id = ${organizationId}::uuid`,
      Prisma.sql`deleted_at IS NULL`,
    ];
    if (query.search) {
      const pattern = `%${escapeLike(query.search)}%`;
      conditions.push(
        Prisma.sql`(f_unaccent(name) ILIKE f_unaccent(${pattern}) OR f_unaccent(code) ILIKE f_unaccent(${pattern}))`,
      );
    }
    if (query.respelCode) {
      const pattern = `%${escapeLike(query.respelCode)}%`;
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM item_type_waste_profiles p WHERE p.item_type_id = item_types.id AND f_unaccent(p.respel_code) ILIKE f_unaccent(${pattern}))`,
      );
    }
    if (query.classification === 'RESPEL') {
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM item_type_waste_profiles p WHERE p.item_type_id = item_types.id AND p.hazardous = true)`,
      );
    } else if (query.classification === 'ORDINARIO') {
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM item_type_waste_profiles p WHERE p.item_type_id = item_types.id AND p.ordinary = true)`,
      );
    } else if (query.classification === 'UNCLASSIFIED') {
      conditions.push(
        Prisma.sql`NOT EXISTS (SELECT 1 FROM item_type_waste_profiles p WHERE p.item_type_id = item_types.id AND (p.hazardous = true OR p.ordinary = true))`,
      );
    }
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
          include: this.include,
        })
      : [];
    const byId = new Map(found.map((wasteType) => [wasteType.id, wasteType]));
    const items = ids
      .map((id) => byId.get(id))
      .filter((wasteType): wasteType is (typeof found)[number] => !!wasteType)
      .map(this.toEntity);
    return { items, total: Number(counts[0]?.total ?? 0) };
  }

  async findById(id: string): Promise<WasteTypeEntity | null> {
    const row = await this.prisma.itemType.findFirst({
      where: { id, deletedAt: null },
      include: this.include,
    });
    return row ? this.toEntity(row) : null;
  }

  async findManyByIds(
    organizationId: string,
    ids: string[],
  ): Promise<WasteTypeEntity[]> {
    const rows = await this.prisma.itemType.findMany({
      where: { organizationId, id: { in: ids }, deletedAt: null },
      include: this.include,
      orderBy: { name: 'asc' },
    });
    return rows.map(this.toEntity);
  }

  async findByCode(
    organizationId: string,
    code: string,
  ): Promise<WasteTypeEntity | null> {
    const row = await this.prisma.itemType.findFirst({
      where: { organizationId, code, deletedAt: null },
      include: this.include,
    });
    return row ? this.toEntity(row) : null;
  }

  async update(id: string, dto: UpdateWasteType): Promise<WasteTypeEntity> {
    const extensionData = await this.extension.update(this.prisma, id, dto);
    const row = await this.prisma.itemType.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        defaultMeasurementUnitId: dto.defaultMeasurementUnitId,
        lockMeasurementUnit: dto.lockMeasurementUnit,
        active: dto.active,
        ...extensionData,
      },
      include: this.include,
    });
    return this.toEntity(row);
  }

  async remove(id: string): Promise<WasteTypeEntity> {
    const row = await this.prisma.itemType.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: this.include,
    });
    return this.toEntity(row);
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
      this.extension.countReferences(this.prisma, id),
      this.prisma.tariff.count({ where: { itemTypeId: id } }),
      this.prisma.orderLine.count({ where: { wasteTypeId: id } }),
      this.prisma.routeTemplateStopLine.count({
        where: { wasteTypeId: id },
      }),
      this.prisma.tripStopLine.count({
        where: { wasteTypeId: id },
      }),
      this.prisma.stopCollection.count({
        where: { wasteTypeId: id },
      }),
      this.prisma.weighingEntry.count({ where: { wasteTypeId: id } }),
    ]);
    return counts.reduce((total, count) => total + count, 0);
  }
}
