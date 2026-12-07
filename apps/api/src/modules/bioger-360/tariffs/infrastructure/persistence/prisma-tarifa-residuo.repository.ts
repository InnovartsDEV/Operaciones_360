import { Injectable } from '@nestjs/common';
import type { Prisma, TariffStatus } from '@prisma/client';
import type {
  AssignClienteTarifaResiduo,
  CreateTarifaResiduo,
  SelectableTarifaResiduo,
  UpdateTarifaResiduo,
} from '@repo/shared';
import { bogotaTodayDate } from '../../../../../common/date/bogota-date';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import {
  isClientTariffInRange,
  isTariffExpired,
  resolveTarifaStatus,
} from '../../domain/tariff-validity';
import type {
  ClienteTarifaResiduoWithTarifa,
  CodeNameRef,
  TarifaResiduo,
} from '../../domain/entities/tarifa.entity';
import type {
  TarifaListQuery,
  TarifaResiduoPage,
  TarifaResiduoRepositoryPort,
  TarifaResiduoSelectableFilter,
} from '../../domain/ports/tarifa-residuo.repository.port';
import {
  ITEM_UNIT,
  asItemUnit,
  itemUnitWhere,
} from '../../../../../lib/tariff-rows';
import { clientTariffKeys } from '../../../../../lib/client-tariff-rows';

const refSelect = { id: true, code: true, name: true } as const;

const tarifaInclude = {
  itemType: { select: refSelect },
  measurementUnit: { select: refSelect },
  wasteDimension: {
    select: { treatmentId: true, treatment: { select: refSelect } },
  },
} as const;

type TarifaRow = Prisma.TariffGetPayload<{
  include: typeof tarifaInclude;
}>;

type DisposalSiteMap = Map<string, CodeNameRef | null>;

const pairKey = (tratamientoId: string, wasteTypeId: string) =>
  `${tratamientoId}:${wasteTypeId}`;

function toTarifa(raw: TarifaRow, sites: DisposalSiteMap): TarifaResiduo {
  const row = asItemUnit(raw);
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    wasteTypeId: row.wasteTypeId,
    tratamientoId: row.tratamientoId,
    measurementUnitId: row.measurementUnitId,
    value: row.value.toNumber(),
    annualIncreasePercent: row.annualIncreasePercent.toNumber(),
    status: resolveTarifaStatus(row.status, row.expiresAt, bogotaTodayDate()),
    expiresAt: row.expiresAt,
    valueUpdatedAt: row.valueUpdatedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    wasteType: row.itemType,
    tratamiento: raw.wasteDimension?.treatment ?? null,
    measurementUnit: row.measurementUnit,
    disposalSite: row.tratamientoId
      ? (sites.get(pairKey(row.tratamientoId, row.wasteTypeId)) ?? null)
      : null,
  };
}

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  return value === null ? null : new Date(value);
}

@Injectable()
export class PrismaTarifaResiduoRepository implements TarifaResiduoRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  private async loadSites(rows: TarifaRow[]): Promise<DisposalSiteMap> {
    const map: DisposalSiteMap = new Map();
    const pairs = rows
      .map(asItemUnit)
      .flatMap((row) =>
        row.tratamientoId
          ? [{ tratamientoId: row.tratamientoId, wasteTypeId: row.wasteTypeId }]
          : [],
      );
    if (pairs.length === 0) return map;
    const links = await this.prisma.wasteTreatmentRule.findMany({
      where: {
        OR: pairs.map((row) => ({
          tratamientoId: row.tratamientoId,
          wasteTypeId: row.wasteTypeId,
        })),
      },
      select: {
        tratamientoId: true,
        wasteTypeId: true,
        disposalSite: { select: refSelect },
      },
    });
    for (const link of links) {
      map.set(pairKey(link.tratamientoId, link.wasteTypeId), link.disposalSite);
    }
    return map;
  }

  private async hydrate(rows: TarifaRow[]): Promise<TarifaResiduo[]> {
    const sites = await this.loadSites(rows);
    return rows.map((row) => toTarifa(row, sites));
  }

  private async hydrateOne(row: TarifaRow): Promise<TarifaResiduo> {
    const [tarifa] = await this.hydrate([row]);
    return tarifa;
  }

  async create(
    organizationId: string,
    dto: CreateTarifaResiduo,
  ): Promise<TarifaResiduo> {
    const row = await this.prisma.tariff.create({
      data: {
        organizationId,
        basis: ITEM_UNIT,
        name: dto.name,
        itemTypeId: dto.wasteTypeId,
        measurementUnitId: dto.measurementUnitId,
        value: dto.value,
        annualIncreasePercent: dto.annualIncreasePercent,
        status: dto.status,
        expiresAt: toDate(dto.expiresAt) ?? null,
        valueUpdatedAt: new Date(),
        ...(dto.tratamientoId
          ? { wasteDimension: { create: { treatmentId: dto.tratamientoId } } }
          : {}),
      },
      include: tarifaInclude,
    });
    return this.hydrateOne(row);
  }

  async findAll(
    organizationId: string,
    query: TarifaListQuery,
  ): Promise<TarifaResiduoPage> {
    const where: Prisma.TariffWhereInput = {
      organizationId,
      deletedAt: null,
      ...itemUnitWhere(),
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
    return { items: await this.hydrate(rows), total };
  }

  async findById(id: string): Promise<TarifaResiduo | null> {
    const row = await this.prisma.tariff.findFirst({
      where: { id, deletedAt: null, ...itemUnitWhere() },
      include: tarifaInclude,
    });
    return row ? this.hydrateOne(row) : null;
  }

  async findByName(
    organizationId: string,
    name: string,
  ): Promise<TarifaResiduo | null> {
    const row = await this.prisma.tariff.findFirst({
      where: { organizationId, name, deletedAt: null, ...itemUnitWhere() },
      include: tarifaInclude,
    });
    return row ? this.hydrateOne(row) : null;
  }

  async findByCombination(
    organizationId: string,
    wasteTypeId: string,
    tratamientoId: string | null,
    measurementUnitId: string,
  ): Promise<TarifaResiduo | null> {
    const row = await this.prisma.tariff.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        ...itemUnitWhere({ wasteTypeId, tratamientoId, measurementUnitId }),
      },
      include: tarifaInclude,
    });
    return row ? this.hydrateOne(row) : null;
  }

  async update(id: string, dto: UpdateTarifaResiduo): Promise<TarifaResiduo> {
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
        itemTypeId: dto.wasteTypeId,
        measurementUnitId: dto.measurementUnitId,
        ...(dto.tratamientoId
          ? {
              wasteDimension: {
                upsert: {
                  create: { treatmentId: dto.tratamientoId },
                  update: { treatmentId: dto.tratamientoId },
                },
              },
            }
          : {}),
        ...(dto.expiresAt !== undefined
          ? { expiresAt: toDate(dto.expiresAt) }
          : {}),
        ...(valueChanged ? { valueUpdatedAt: new Date() } : {}),
      },
      include: tarifaInclude,
    });
    return this.hydrateOne(row);
  }

  async setStatus(id: string, status: TariffStatus): Promise<TarifaResiduo> {
    const row = await this.prisma.tariff.update({
      where: { id },
      data: { status },
      include: tarifaInclude,
    });
    return this.hydrateOne(row);
  }

  async remove(id: string): Promise<TarifaResiduo> {
    const row = await this.prisma.tariff.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: tarifaInclude,
    });
    return this.hydrateOne(row);
  }

  async findSelectable(
    organizationId: string,
    clientId: string | null,
    filter: TarifaResiduoSelectableFilter,
  ): Promise<SelectableTarifaResiduo[]> {
    const today = bogotaTodayDate();
    const tarifaWhere: Prisma.TariffWhereInput = {
      organizationId,
      deletedAt: null,
      status: 'ACTIVA',
      ...itemUnitWhere({
        wasteTypeId: filter.wasteTypeId,
        tratamientoId: filter.tratamientoId,
      }),
    };
    const unitInclude = {
      measurementUnit: { select: { name: true } },
      wasteDimension: { select: { treatmentId: true } },
    } as const;

    if (clientId) {
      const assignments = await this.prisma.clientTariff.findMany({
        where: { clientId, tariff: tarifaWhere },
        include: { tariff: { include: unitInclude } },
        orderBy: { createdAt: 'asc' },
      });
      const result = assignments
        .filter(
          (row) =>
            isClientTariffInRange(row, today) &&
            !isTariffExpired(row.tariff.expiresAt, today),
        )
        .map((row) => {
          const tariff = asItemUnit(row.tariff);
          return {
            id: tariff.id,
            name: tariff.name,
            value:
              row.negotiatedValue !== null
                ? row.negotiatedValue.toNumber()
                : tariff.value.toNumber(),
            listValue: tariff.value.toNumber(),
            wasteTypeId: tariff.wasteTypeId,
            tratamientoId: tariff.tratamientoId,
            measurementUnitId: tariff.measurementUnitId,
            measurementUnitName: tariff.measurementUnit?.name ?? '',
            isNegotiated: row.negotiatedValue !== null,
          };
        });
      if (result.length > 0) return result;
    }

    const rows = await this.prisma.tariff.findMany({
      where: tarifaWhere,
      include: unitInclude,
      orderBy: { name: 'asc' },
    });
    return rows
      .filter((row) => !isTariffExpired(row.expiresAt, today))
      .map(asItemUnit)
      .map((row) => ({
        id: row.id,
        name: row.name,
        value: row.value.toNumber(),
        listValue: row.value.toNumber(),
        wasteTypeId: row.wasteTypeId,
        tratamientoId: row.tratamientoId,
        measurementUnitId: row.measurementUnitId,
        measurementUnitName: row.measurementUnit?.name ?? '',
        isNegotiated: false,
      }));
  }

  private toAssignment(
    row: Prisma.ClientTariffGetPayload<{
      include: { tariff: { include: typeof tarifaInclude } };
    }>,
    sites: DisposalSiteMap,
  ): ClienteTarifaResiduoWithTarifa {
    return {
      id: row.id,
      clientId: row.clientId,
      tarifaResiduoId: row.tariffId,
      negotiatedValue:
        row.negotiatedValue === null ? null : row.negotiatedValue.toNumber(),
      validFrom: row.validFrom,
      validUntil: row.validUntil,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      tarifaResiduo: toTarifa(row.tariff, sites),
    };
  }

  async listByClient(
    clientId: string,
  ): Promise<ClienteTarifaResiduoWithTarifa[]> {
    const rows = await this.prisma.clientTariff.findMany({
      where: { clientId, tariff: itemUnitWhere() },
      include: { tariff: { include: tarifaInclude } },
      orderBy: { createdAt: 'asc' },
    });
    const sites = await this.loadSites(rows.map((row) => row.tariff));
    return rows.map((row) => this.toAssignment(row, sites));
  }

  async findAssignment(
    clientId: string,
    tarifaResiduoId: string,
  ): Promise<ClienteTarifaResiduoWithTarifa | null> {
    const row = await this.prisma.clientTariff.findFirst({
      where: { clientId, tariffId: tarifaResiduoId, tariff: itemUnitWhere() },
      include: { tariff: { include: tarifaInclude } },
    });
    if (!row) return null;
    const sites = await this.loadSites([row.tariff]);
    return this.toAssignment(row, sites);
  }

  async assignToClient(
    clientId: string,
    dto: AssignClienteTarifaResiduo,
  ): Promise<ClienteTarifaResiduoWithTarifa> {
    const values = {
      negotiatedValue: dto.negotiatedValue ?? null,
      validFrom: toDate(dto.validFrom) ?? null,
      validUntil: toDate(dto.validUntil) ?? null,
    };
    const row = await this.prisma.clientTariff.upsert({
      where: {
        clientId_tariffId: { clientId, tariffId: dto.tarifaResiduoId },
      },
      create: {
        ...(await clientTariffKeys(this.prisma, clientId, dto.tarifaResiduoId)),
        ...values,
      },
      update: values,
      include: { tariff: { include: tarifaInclude } },
    });
    const sites = await this.loadSites([row.tariff]);
    return this.toAssignment(row, sites);
  }

  async unassignFromClient(
    clientId: string,
    tarifaResiduoId: string,
  ): Promise<void> {
    await this.prisma.clientTariff.delete({
      where: { clientId_tariffId: { clientId, tariffId: tarifaResiduoId } },
    });
  }
}
