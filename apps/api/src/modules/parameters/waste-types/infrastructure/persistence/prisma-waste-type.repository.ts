import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  WASTE_REQUEST_CATALOG_CODES,
  type CreateWasteType,
  type UpdateWasteType,
  type WasteTypeListQuery,
} from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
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

  create(
    organizationId: string,
    dto: CreateWasteType,
  ): Promise<WasteTypeEntity> {
    return this.prisma.tipoResiduo.create({
      data: {
        organizationId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        codigoRespel: dto.codigoRespel,
        peligroso: dto.peligroso,
        ordinario: dto.ordinario,
        defaultMeasurementUnitId: dto.defaultMeasurementUnitId,
        lockMeasurementUnit: dto.lockMeasurementUnit,
        active: dto.active,
      },
    });
  }

  async findPage(
    organizationId: string,
    query: WasteTypeListQuery,
  ): Promise<WasteTypePage> {
    if (query.search) {
      return this.searchPage(organizationId, query);
    }
    const where: Prisma.TipoResiduoWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.active === undefined ? {} : { active: query.active }),
    };
    const [items, total] = await Promise.all([
      this.prisma.tipoResiduo.findMany({
        where,
        orderBy:
          query.sort === 'name'
            ? [{ name: 'asc' }, { id: 'asc' }]
            : [{ createdAt: 'asc' }, { id: 'asc' }],
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.tipoResiduo.count({ where }),
    ]);
    return { items, total };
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
        Prisma.sql`SELECT id FROM tipo_residuo WHERE ${where} ORDER BY ${order} LIMIT ${query.limit} OFFSET ${query.offset}`,
      ),
      this.prisma.$queryRaw<{ total: bigint }[]>(
        Prisma.sql`SELECT COUNT(*) AS total FROM tipo_residuo WHERE ${where}`,
      ),
    ]);
    const ids = rows.map((row) => row.id);
    const found = ids.length
      ? await this.prisma.tipoResiduo.findMany({ where: { id: { in: ids } } })
      : [];
    const byId = new Map(found.map((wasteType) => [wasteType.id, wasteType]));
    const items = ids
      .map((id) => byId.get(id))
      .filter((wasteType): wasteType is (typeof found)[number] => !!wasteType);
    return { items, total: Number(counts[0]?.total ?? 0) };
  }

  findById(id: string): Promise<WasteTypeEntity | null> {
    return this.prisma.tipoResiduo.findFirst({
      where: { id, deletedAt: null },
    });
  }

  findManyByIds(
    organizationId: string,
    ids: string[],
  ): Promise<WasteTypeEntity[]> {
    return this.prisma.tipoResiduo.findMany({
      where: { organizationId, id: { in: ids }, deletedAt: null },
      orderBy: { name: 'asc' },
    });
  }

  findByCode(
    organizationId: string,
    code: string,
  ): Promise<WasteTypeEntity | null> {
    return this.prisma.tipoResiduo.findFirst({
      where: { organizationId, code, deletedAt: null },
    });
  }

  update(id: string, dto: UpdateWasteType): Promise<WasteTypeEntity> {
    return this.prisma.tipoResiduo.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        codigoRespel: dto.codigoRespel,
        peligroso: dto.peligroso,
        ordinario: dto.ordinario,
        defaultMeasurementUnitId: dto.defaultMeasurementUnitId,
        lockMeasurementUnit: dto.lockMeasurementUnit,
        active: dto.active,
      },
    });
  }

  remove(id: string): Promise<WasteTypeEntity> {
    return this.prisma.tipoResiduo.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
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
