import { Injectable } from '@nestjs/common';
import type {
  ClientTariff as PrismaClientTariff,
  Prisma,
  Tariff as PrismaTariff,
  TariffStatus,
} from '@prisma/client';
import type {
  AssignClientTariff,
  CreateTariff,
  SelectableTariff,
  UpdateTariff,
} from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  ClientTariffAssignment,
  Tariff,
} from '../../domain/entities/tariff.entity';
import {
  TariffListQuery,
  TariffPage,
  TariffRepositoryPort,
} from '../../domain/ports/tariff.repository.port';

type PrismaClientTariffWithTariff = PrismaClientTariff & {
  tariff: PrismaTariff;
};

function toTariff(row: PrismaTariff): Tariff {
  const status: TariffStatus =
    row.status === 'ACTIVA' &&
    row.expiresAt &&
    row.expiresAt.getTime() < Date.now()
      ? 'VENCIDA'
      : row.status;
  return {
    ...row,
    value: row.value.toNumber(),
    annualIncreasePercent: row.annualIncreasePercent.toNumber(),
    wasteTypeId: row.wasteTypeId,
    tratamientoId: row.tratamientoId,
    status,
  };
}

function toAssignment(
  row: PrismaClientTariffWithTariff,
): ClientTariffAssignment {
  return {
    ...row,
    negotiatedValue:
      row.negotiatedValue === null ? null : row.negotiatedValue.toNumber(),
    tariff: toTariff(row.tariff),
  };
}

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  return value === null ? null : new Date(value);
}

@Injectable()
export class PrismaTariffRepository implements TariffRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async create(organizationId: string, dto: CreateTariff): Promise<Tariff> {
    const row = await this.prisma.tariff.create({
      data: {
        organizationId,
        name: dto.name,
        value: dto.value,
        annualIncreasePercent: dto.annualIncreasePercent,
        status: dto.status,
        expiresAt: toDate(dto.expiresAt) ?? null,
        vehicleTypeId: dto.vehicleTypeId ?? null,
        wasteTypeId: dto.wasteTypeId ?? null,
        tratamientoId: dto.tratamientoId ?? null,
        valueUpdatedAt: new Date(),
      },
    });
    return toTariff(row);
  }

  async findAll(
    organizationId: string,
    query: TariffListQuery,
  ): Promise<TariffPage> {
    const where: Prisma.TariffWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.tariff.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        take: query.limit,
        skip: query.offset ?? 0,
      }),
      this.prisma.tariff.count({ where }),
    ]);

    return { items: rows.map(toTariff), total };
  }

  async findById(id: string): Promise<Tariff | null> {
    const row = await this.prisma.tariff.findUnique({
      where: { id, deletedAt: null },
    });
    return row ? toTariff(row) : null;
  }

  async findByName(
    organizationId: string,
    name: string,
  ): Promise<Tariff | null> {
    const row = await this.prisma.tariff.findFirst({
      where: { organizationId, name, deletedAt: null },
    });
    return row ? toTariff(row) : null;
  }

  async update(id: string, dto: UpdateTariff): Promise<Tariff> {
    const valueChanged =
      dto.value !== undefined &&
      (
        await this.prisma.tariff.findUnique({ where: { id } })
      )?.value.toNumber() !== dto.value;

    const row = await this.prisma.tariff.update({
      where: { id },
      data: {
        name: dto.name,
        value: dto.value,
        annualIncreasePercent: dto.annualIncreasePercent,
        status: dto.status,
        ...(dto.expiresAt !== undefined
          ? { expiresAt: toDate(dto.expiresAt) }
          : {}),
        ...(dto.vehicleTypeId !== undefined
          ? { vehicleTypeId: dto.vehicleTypeId }
          : {}),
        ...(dto.wasteTypeId !== undefined
          ? { wasteTypeId: dto.wasteTypeId }
          : {}),
        ...(dto.tratamientoId !== undefined
          ? { tratamientoId: dto.tratamientoId }
          : {}),
        ...(valueChanged ? { valueUpdatedAt: new Date() } : {}),
      },
    });
    return toTariff(row);
  }

  async setStatus(id: string, status: TariffStatus): Promise<Tariff> {
    const row = await this.prisma.tariff.update({
      where: { id },
      data: { status },
    });
    return toTariff(row);
  }

  async remove(id: string): Promise<Tariff> {
    const row = await this.prisma.tariff.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return toTariff(row);
  }

  async findSelectable(
    organizationId: string,
    clientId: string | null,
  ): Promise<SelectableTariff[]> {
    return this.resolveSelectable(organizationId, clientId, null);
  }

  async findSelectableByWasteType(
    organizationId: string,
    clientId: string | null,
    wasteTypeId: string,
  ): Promise<SelectableTariff[]> {
    return this.resolveSelectable(organizationId, clientId, wasteTypeId);
  }

  async findSelectableByTreatments(
    organizationId: string,
    clientId: string | null,
    treatmentIds: string[],
  ): Promise<SelectableTariff[]> {
    if (treatmentIds.length === 0) return [];
    const now = new Date();

    if (clientId) {
      const assignments = await this.prisma.clientTariff.findMany({
        where: {
          clientId,
          tariff: {
            organizationId,
            deletedAt: null,
            status: 'ACTIVA',
            tratamientoId: { in: treatmentIds },
          },
        },
        include: { tariff: true },
      });
      const result = assignments
        .filter((row) => {
          if (row.validFrom && row.validFrom.getTime() > now.getTime())
            return false;
          if (row.validUntil && row.validUntil.getTime() < now.getTime())
            return false;
          return true;
        })
        .map((row) => {
          const tariff = toTariff(row.tariff);
          return {
            id: tariff.id,
            name: tariff.name,
            value:
              row.negotiatedValue !== null
                ? row.negotiatedValue.toNumber()
                : tariff.value,
            vehicleTypeId: tariff.vehicleTypeId,
            wasteTypeId: tariff.wasteTypeId,
            tratamientoId: tariff.tratamientoId,
            isNegotiated: row.negotiatedValue !== null,
          };
        });
      if (result.length > 0) return result;
    }

    return this.findCatalogTariffsByTreatments(organizationId, treatmentIds);
  }

  private async findCatalogTariffsByTreatments(
    organizationId: string,
    treatmentIds: string[],
  ): Promise<SelectableTariff[]> {
    const rows = await this.prisma.tariff.findMany({
      where: {
        organizationId,
        deletedAt: null,
        status: 'ACTIVA',
        tratamientoId: { in: treatmentIds },
      },
    });
    return rows.map(toTariff).map((t) => ({
      id: t.id,
      name: t.name,
      value: t.value,
      vehicleTypeId: t.vehicleTypeId,
      wasteTypeId: t.wasteTypeId,
      tratamientoId: t.tratamientoId,
      isNegotiated: false,
    }));
  }

  private async resolveSelectable(
    organizationId: string,
    clientId: string | null,
    wasteTypeId: string | null,
  ): Promise<SelectableTariff[]> {
    const now = new Date();
    const filterByWasteType = wasteTypeId !== null;

    if (clientId) {
      const rows = await this.prisma.clientTariff.findMany({
        where: { clientId, tariff: { organizationId, deletedAt: null } },
        include: { tariff: true },
      });
      const result: SelectableTariff[] = [];
      for (const row of rows) {
        if (row.validFrom && row.validFrom.getTime() > now.getTime()) continue;
        if (row.validUntil && row.validUntil.getTime() < now.getTime())
          continue;
        const tariff = toTariff(row.tariff);
        if (tariff.status !== 'ACTIVA') continue;
        if (filterByWasteType && tariff.wasteTypeId !== wasteTypeId) continue;
        result.push({
          id: tariff.id,
          name: tariff.name,
          value:
            row.negotiatedValue !== null
              ? row.negotiatedValue.toNumber()
              : tariff.value,
          vehicleTypeId: tariff.vehicleTypeId,
          wasteTypeId: tariff.wasteTypeId,
          tratamientoId: tariff.tratamientoId,
          isNegotiated: row.negotiatedValue !== null,
        });
      }
      if (result.length > 0) return result;
    }

    return this.findCatalogTariffs(organizationId, wasteTypeId);
  }

  private async findCatalogTariffs(
    organizationId: string,
    wasteTypeId: string | null,
  ): Promise<SelectableTariff[]> {
    const rows = await this.prisma.tariff.findMany({
      where: {
        organizationId,
        deletedAt: null,
        ...(wasteTypeId !== null ? { wasteTypeId } : {}),
      },
    });
    return rows
      .map(toTariff)
      .filter((t) => t.status === 'ACTIVA')
      .map((t) => ({
        id: t.id,
        name: t.name,
        value: t.value,
        vehicleTypeId: t.vehicleTypeId,
        wasteTypeId: t.wasteTypeId,
        tratamientoId: t.tratamientoId,
        isNegotiated: false,
      }));
  }

  async listByClient(clientId: string): Promise<ClientTariffAssignment[]> {
    const rows = await this.prisma.clientTariff.findMany({
      where: { clientId },
      include: { tariff: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toAssignment);
  }

  async findAssignment(
    clientId: string,
    tariffId: string,
  ): Promise<ClientTariffAssignment | null> {
    const row = await this.prisma.clientTariff.findUnique({
      where: { clientId_tariffId: { clientId, tariffId } },
      include: { tariff: true },
    });
    return row ? toAssignment(row) : null;
  }

  async assignToClient(
    clientId: string,
    dto: AssignClientTariff,
  ): Promise<ClientTariffAssignment> {
    const row = await this.prisma.clientTariff.upsert({
      where: { clientId_tariffId: { clientId, tariffId: dto.tariffId } },
      create: {
        clientId,
        tariffId: dto.tariffId,
        negotiatedValue: dto.negotiatedValue ?? null,
        validFrom: toDate(dto.validFrom) ?? null,
        validUntil: toDate(dto.validUntil) ?? null,
      },
      update: {
        negotiatedValue: dto.negotiatedValue ?? null,
        validFrom: toDate(dto.validFrom) ?? null,
        validUntil: toDate(dto.validUntil) ?? null,
      },
      include: { tariff: true },
    });
    return toAssignment(row);
  }

  async unassignFromClient(clientId: string, tariffId: string): Promise<void> {
    await this.prisma.clientTariff.delete({
      where: { clientId_tariffId: { clientId, tariffId } },
    });
  }
}
