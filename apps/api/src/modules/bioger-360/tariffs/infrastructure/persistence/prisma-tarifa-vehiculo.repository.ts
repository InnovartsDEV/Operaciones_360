import { Injectable } from '@nestjs/common';
import type { Prisma, TariffStatus } from '@prisma/client';
import type {
  AssignClienteTarifaVehiculo,
  CreateTarifaVehiculo,
  SelectableTarifaVehiculo,
  UpdateTarifaVehiculo,
} from '@repo/shared';
import { bogotaTodayDate } from '../../../../../common/date/bogota-date';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import {
  isClientTariffInRange,
  isTariffExpired,
  resolveTarifaStatus,
} from '../../domain/tariff-validity';
import type {
  ClienteTarifaVehiculoWithTarifa,
  TarifaVehiculo,
} from '../../domain/entities/tarifa.entity';
import type { TarifaListQuery } from '../../domain/ports/tarifa-residuo.repository.port';
import type {
  TarifaVehiculoPage,
  TarifaVehiculoRepositoryPort,
  TarifaVehiculoSelectableFilter,
} from '../../domain/ports/tarifa-vehiculo.repository.port';
import { VEHICLE_TYPE } from '../../../../../lib/tariff-rows';
import { clientTariffKeys } from '../../../../../lib/client-tariff-rows';

const tarifaInclude = {
  vehicleType: { select: { id: true, code: true, name: true } },
} as const;

type TarifaRow = Prisma.TariffGetPayload<{
  include: typeof tarifaInclude;
}>;

function toTarifa(row: TarifaRow): TarifaVehiculo {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    vehicleTypeId: row.vehicleTypeId ?? '',
    value: row.value.toNumber(),
    annualIncreasePercent: row.annualIncreasePercent.toNumber(),
    status: resolveTarifaStatus(row.status, row.expiresAt, bogotaTodayDate()),
    expiresAt: row.expiresAt,
    valueUpdatedAt: row.valueUpdatedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    vehicleType: row.vehicleType,
  };
}

function toAssignment(
  row: Prisma.ClientTariffGetPayload<{
    include: { tariff: { include: typeof tarifaInclude } };
  }>,
): ClienteTarifaVehiculoWithTarifa {
  return {
    id: row.id,
    clientId: row.clientId,
    tarifaVehiculoId: row.tariffId,
    negotiatedValue:
      row.negotiatedValue === null ? null : row.negotiatedValue.toNumber(),
    validFrom: row.validFrom,
    validUntil: row.validUntil,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    tarifaVehiculo: toTarifa(row.tariff),
  };
}

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  return value === null ? null : new Date(value);
}

@Injectable()
export class PrismaTarifaVehiculoRepository implements TarifaVehiculoRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    organizationId: string,
    dto: CreateTarifaVehiculo,
  ): Promise<TarifaVehiculo> {
    const row = await this.prisma.tariff.create({
      data: {
        organizationId,
        basis: VEHICLE_TYPE,
        name: dto.name,
        vehicleTypeId: dto.vehicleTypeId,
        value: dto.value,
        annualIncreasePercent: dto.annualIncreasePercent,
        status: dto.status,
        expiresAt: toDate(dto.expiresAt) ?? null,
        valueUpdatedAt: new Date(),
      },
      include: tarifaInclude,
    });
    return toTarifa(row);
  }

  async findAll(
    organizationId: string,
    query: TarifaListQuery,
  ): Promise<TarifaVehiculoPage> {
    const where: Prisma.TariffWhereInput = {
      organizationId,
      deletedAt: null,
      basis: VEHICLE_TYPE,
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.tariff.findMany({
        where,
        include: tarifaInclude,
        orderBy: { createdAt: 'asc' },
        take: query.limit,
        skip: query.offset ?? 0,
      }),
      this.prisma.tariff.count({ where }),
    ]);
    return { items: rows.map(toTarifa), total };
  }

  async findById(id: string): Promise<TarifaVehiculo | null> {
    const row = await this.prisma.tariff.findFirst({
      where: { id, deletedAt: null, basis: VEHICLE_TYPE },
      include: tarifaInclude,
    });
    return row ? toTarifa(row) : null;
  }

  async findByName(
    organizationId: string,
    name: string,
  ): Promise<TarifaVehiculo | null> {
    const row = await this.prisma.tariff.findFirst({
      where: { organizationId, name, deletedAt: null, basis: VEHICLE_TYPE },
      include: tarifaInclude,
    });
    return row ? toTarifa(row) : null;
  }

  async findByVehicleType(
    organizationId: string,
    vehicleTypeId: string,
  ): Promise<TarifaVehiculo | null> {
    const row = await this.prisma.tariff.findFirst({
      where: {
        organizationId,
        vehicleTypeId,
        deletedAt: null,
        basis: VEHICLE_TYPE,
      },
      include: tarifaInclude,
    });
    return row ? toTarifa(row) : null;
  }

  async update(id: string, dto: UpdateTarifaVehiculo): Promise<TarifaVehiculo> {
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
        vehicleTypeId: dto.vehicleTypeId,
        ...(dto.expiresAt !== undefined
          ? { expiresAt: toDate(dto.expiresAt) }
          : {}),
        ...(valueChanged ? { valueUpdatedAt: new Date() } : {}),
      },
      include: tarifaInclude,
    });
    return toTarifa(row);
  }

  async setStatus(id: string, status: TariffStatus): Promise<TarifaVehiculo> {
    const row = await this.prisma.tariff.update({
      where: { id },
      data: { status },
      include: tarifaInclude,
    });
    return toTarifa(row);
  }

  async remove(id: string): Promise<TarifaVehiculo> {
    const row = await this.prisma.tariff.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: tarifaInclude,
    });
    return toTarifa(row);
  }

  async findSelectable(
    organizationId: string,
    clientId: string | null,
    filter: TarifaVehiculoSelectableFilter,
  ): Promise<SelectableTarifaVehiculo[]> {
    const today = bogotaTodayDate();
    const tarifaWhere: Prisma.TariffWhereInput = {
      organizationId,
      deletedAt: null,
      basis: VEHICLE_TYPE,
      status: 'ACTIVA',
      ...(filter.vehicleTypeId ? { vehicleTypeId: filter.vehicleTypeId } : {}),
    };

    if (clientId) {
      const assignments = await this.prisma.clientTariff.findMany({
        where: { clientId, tariff: tarifaWhere },
        include: { tariff: true },
        orderBy: { createdAt: 'asc' },
      });
      const result = assignments
        .filter(
          (row) =>
            isClientTariffInRange(row, today) &&
            !isTariffExpired(row.tariff.expiresAt, today),
        )
        .map((row) => ({
          id: row.tariff.id,
          name: row.tariff.name,
          value:
            row.negotiatedValue !== null
              ? row.negotiatedValue.toNumber()
              : row.tariff.value.toNumber(),
          listValue: row.tariff.value.toNumber(),
          vehicleTypeId: row.tariff.vehicleTypeId ?? '',
          isNegotiated: row.negotiatedValue !== null,
        }));
      if (result.length > 0) return result;
    }

    const rows = await this.prisma.tariff.findMany({
      where: tarifaWhere,
      orderBy: { name: 'asc' },
    });
    return rows
      .filter((row) => !isTariffExpired(row.expiresAt, today))
      .map((row) => ({
        id: row.id,
        name: row.name,
        value: row.value.toNumber(),
        listValue: row.value.toNumber(),
        vehicleTypeId: row.vehicleTypeId ?? '',
        isNegotiated: false,
      }));
  }

  async listByClient(
    clientId: string,
  ): Promise<ClienteTarifaVehiculoWithTarifa[]> {
    const rows = await this.prisma.clientTariff.findMany({
      where: { clientId, tariff: { basis: VEHICLE_TYPE } },
      include: { tariff: { include: tarifaInclude } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toAssignment);
  }

  async findAssignment(
    clientId: string,
    tarifaVehiculoId: string,
  ): Promise<ClienteTarifaVehiculoWithTarifa | null> {
    const row = await this.prisma.clientTariff.findFirst({
      where: {
        clientId,
        tariffId: tarifaVehiculoId,
        tariff: { basis: VEHICLE_TYPE },
      },
      include: { tariff: { include: tarifaInclude } },
    });
    return row ? toAssignment(row) : null;
  }

  async assignToClient(
    clientId: string,
    dto: AssignClienteTarifaVehiculo,
  ): Promise<ClienteTarifaVehiculoWithTarifa> {
    const values = {
      negotiatedValue: dto.negotiatedValue ?? null,
      validFrom: toDate(dto.validFrom) ?? null,
      validUntil: toDate(dto.validUntil) ?? null,
    };
    const row = await this.prisma.clientTariff.upsert({
      where: {
        clientId_tariffId: { clientId, tariffId: dto.tarifaVehiculoId },
      },
      create: {
        ...(await clientTariffKeys(
          this.prisma,
          clientId,
          dto.tarifaVehiculoId,
        )),
        ...values,
      },
      update: values,
      include: { tariff: { include: tarifaInclude } },
    });
    return toAssignment(row);
  }

  async unassignFromClient(
    clientId: string,
    tarifaVehiculoId: string,
  ): Promise<void> {
    await this.prisma.clientTariff.delete({
      where: { clientId_tariffId: { clientId, tariffId: tarifaVehiculoId } },
    });
  }
}
