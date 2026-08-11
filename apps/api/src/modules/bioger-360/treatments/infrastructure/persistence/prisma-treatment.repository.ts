import { Injectable } from '@nestjs/common';
import type { Tratamiento as PrismaTratamiento } from '@prisma/client';
import type { CreateTreatment, Treatment, UpdateTreatment } from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  TreatmentEntity,
  TreatmentWithWasteTypeIdsEntity,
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

@Injectable()
export class PrismaTreatmentRepository implements TreatmentRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    organizationId: string,
    dto: CreateTreatment,
  ): Promise<TreatmentEntity> {
    const row = await this.prisma.tratamiento.create({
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
  ): Promise<TreatmentWithWasteTypeIdsEntity[]> {
    const rows = await this.prisma.tratamiento.findMany({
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
      },
      include: { wasteTypes: { select: { wasteTypeId: true } } },
      orderBy: { name: 'asc' },
    });

    return rows.map((row) => ({
      ...toTreatment(row),
      wasteTypeIds: row.wasteTypes.map((wt) => wt.wasteTypeId),
    }));
  }

  async findById(id: string): Promise<TreatmentEntity | null> {
    const row = await this.prisma.tratamiento.findUnique({
      where: { id, deletedAt: null },
    });
    return row ? toTreatment(row) : null;
  }

  async findByCode(
    organizationId: string,
    code: string,
  ): Promise<TreatmentEntity | null> {
    const row = await this.prisma.tratamiento.findFirst({
      where: { organizationId, code, deletedAt: null },
    });
    return row ? toTreatment(row) : null;
  }

  async update(id: string, dto: UpdateTreatment): Promise<TreatmentEntity> {
    const row = await this.prisma.tratamiento.update({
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
    const row = await this.prisma.tratamiento.update({
      where: { id },
      data: { active },
    });
    return toTreatment(row);
  }

  async remove(id: string): Promise<TreatmentEntity> {
    const row = await this.prisma.tratamiento.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return toTreatment(row);
  }

  async assignWasteType(
    treatmentId: string,
    wasteTypeId: string,
  ): Promise<void> {
    await this.prisma.tratamientoTipoResiduo.upsert({
      where: {
        tratamientoId_wasteTypeId: { tratamientoId: treatmentId, wasteTypeId },
      },
      create: { tratamientoId: treatmentId, wasteTypeId },
      update: {},
    });
  }

  async unassignWasteType(
    treatmentId: string,
    wasteTypeId: string,
  ): Promise<void> {
    await this.prisma.tratamientoTipoResiduo.deleteMany({
      where: { tratamientoId: treatmentId, wasteTypeId },
    });
  }

  async findByWasteType(
    organizationId: string,
    wasteTypeId: string,
  ): Promise<TreatmentEntity[]> {
    const rows = await this.prisma.tratamiento.findMany({
      where: {
        organizationId,
        deletedAt: null,
        active: true,
        wasteTypes: { some: { wasteTypeId } },
      },
      orderBy: { name: 'asc' },
    });
    return rows.map(toTreatment);
  }
}
