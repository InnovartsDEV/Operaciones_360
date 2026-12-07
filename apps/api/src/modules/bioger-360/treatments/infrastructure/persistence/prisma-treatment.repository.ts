import { Injectable } from '@nestjs/common';
import type {
  Prisma,
  WasteTreatment as PrismaTratamiento,
} from '@prisma/client';
import type {
  CreateTreatment,
  Treatment,
  TreatmentWasteTypeItem,
  UpdateTreatment,
} from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import {
  TreatmentEntity,
  TreatmentWithDisposalSiteEntity,
  TreatmentWithWasteTypesEntity,
} from '../../domain/entities/treatment.entity';
import {
  TreatmentListQuery,
  TreatmentRepositoryPort,
} from '../../domain/ports/treatment.repository.port';

function toTreatment(row: PrismaTratamiento): Treatment {
  return {
    id: row.id,
    organizationId: row.organizationId,
    code: row.code,
    name: row.name,
    description: row.description,
    active: row.active,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const CODE_NAME_SELECT = { id: true, code: true, name: true } as const;

const WITH_WASTE_TYPES_INCLUDE = {
  wasteTypes: {
    include: {
      wasteType: { select: CODE_NAME_SELECT },
      disposalSite: { select: CODE_NAME_SELECT },
    },
    orderBy: { wasteType: { name: 'asc' } },
  },
} satisfies Prisma.WasteTreatmentInclude;

type TreatmentRowWithWasteTypes = Prisma.WasteTreatmentGetPayload<{
  include: typeof WITH_WASTE_TYPES_INCLUDE;
}>;

function toTreatmentWithWasteTypes(
  row: TreatmentRowWithWasteTypes,
): TreatmentWithWasteTypesEntity {
  return {
    ...toTreatment(row),
    wasteTypes: row.wasteTypes.map((link) => ({
      wasteTypeId: link.wasteTypeId,
      wasteType: link.wasteType,
      disposalSite: link.disposalSite,
    })),
  };
}

@Injectable()
export class PrismaTreatmentRepository implements TreatmentRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    organizationId: string,
    dto: CreateTreatment,
  ): Promise<TreatmentEntity> {
    const row = await this.prisma.wasteTreatment.create({
      data: {
        organizationId,
        code: dto.code,
        name: dto.name,
        description: dto.description ?? null,
        active: dto.active,
      },
    });
    return toTreatment(row);
  }

  async findAll(
    organizationId: string,
    query: TreatmentListQuery,
  ): Promise<TreatmentWithWasteTypesEntity[]> {
    const rows = await this.prisma.wasteTreatment.findMany({
      where: {
        organizationId,
        deletedAt: null,
        ...(query.includeInactive ? {} : { active: true }),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { code: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(query.wasteTypeId
          ? { wasteTypes: { some: { wasteTypeId: query.wasteTypeId } } }
          : {}),
      },
      include: WITH_WASTE_TYPES_INCLUDE,
      orderBy: { name: 'asc' },
    });

    return rows.map(toTreatmentWithWasteTypes);
  }

  async findByIdWithWasteTypes(
    id: string,
  ): Promise<TreatmentWithWasteTypesEntity | null> {
    const row = await this.prisma.wasteTreatment.findUnique({
      where: { id, deletedAt: null },
      include: WITH_WASTE_TYPES_INCLUDE,
    });
    return row ? toTreatmentWithWasteTypes(row) : null;
  }

  async findById(id: string): Promise<TreatmentEntity | null> {
    const row = await this.prisma.wasteTreatment.findUnique({
      where: { id, deletedAt: null },
    });
    return row ? toTreatment(row) : null;
  }

  async findByCode(
    organizationId: string,
    code: string,
  ): Promise<TreatmentEntity | null> {
    const row = await this.prisma.wasteTreatment.findFirst({
      where: { organizationId, code, deletedAt: null },
    });
    return row ? toTreatment(row) : null;
  }

  async update(id: string, dto: UpdateTreatment): Promise<TreatmentEntity> {
    const row = await this.prisma.wasteTreatment.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.active !== undefined ? { active: dto.active } : {}),
      },
    });
    return toTreatment(row);
  }

  async setActive(id: string, active: boolean): Promise<TreatmentEntity> {
    const row = await this.prisma.wasteTreatment.update({
      where: { id },
      data: { active },
    });
    return toTreatment(row);
  }

  async remove(id: string): Promise<TreatmentEntity> {
    const row = await this.prisma.wasteTreatment.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return toTreatment(row);
  }

  async replaceWasteTypes(
    treatmentId: string,
    items: TreatmentWasteTypeItem[],
  ): Promise<void> {
    const wasteTypeIds = items.map((item) => item.wasteTypeId);
    await this.prisma.$transaction([
      this.prisma.wasteTreatmentRule.deleteMany({
        where: {
          tratamientoId: treatmentId,
          wasteTypeId: { notIn: wasteTypeIds },
        },
      }),
      ...items.map((item) =>
        this.prisma.wasteTreatmentRule.upsert({
          where: {
            tratamientoId_wasteTypeId: {
              tratamientoId: treatmentId,
              wasteTypeId: item.wasteTypeId,
            },
          },
          create: {
            tratamientoId: treatmentId,
            wasteTypeId: item.wasteTypeId,
            disposalSiteId: item.disposalSiteId,
          },
          update: { disposalSiteId: item.disposalSiteId },
        }),
      ),
    ]);
  }

  async findByWasteType(
    organizationId: string,
    wasteTypeId: string,
  ): Promise<TreatmentWithDisposalSiteEntity[]> {
    const rows = await this.prisma.wasteTreatment.findMany({
      where: {
        organizationId,
        deletedAt: null,
        active: true,
        wasteTypes: { some: { wasteTypeId } },
      },
      include: {
        wasteTypes: {
          where: { wasteTypeId },
          include: { disposalSite: { select: CODE_NAME_SELECT } },
        },
      },
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => ({
      ...toTreatment(row),
      disposalSite: row.wasteTypes[0]?.disposalSite ?? null,
    }));
  }
}
