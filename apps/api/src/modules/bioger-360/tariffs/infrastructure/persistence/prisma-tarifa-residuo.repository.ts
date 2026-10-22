import { Injectable } from '@nestjs/common';
import type { Prisma, TariffStatus } from '@prisma/client';
import type {
  AssignClienteTarifaResiduo,
  CreateTarifaResiduo,
  SelectableTarifaResiduo,
  UpdateTarifaResiduo,
} from '@repo/shared';
import { bogotaTodayDate } from '../../../../../common/date/bogota-date';
import { PrismaService } from '../../../../prisma/prisma.service';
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

const refSelect = { id: true, code: true, name: true } as const;

const tarifaInclude = {
  wasteType: { select: refSelect },
  tratamiento: { select: refSelect },
  measurementUnit: { select: refSelect },
} as const;

type TarifaRow = Prisma.TarifaResiduoGetPayload<{
  include: typeof tarifaInclude;
}>;

type DisposalSiteMap = Map<string, CodeNameRef | null>;

const pairKey = (tratamientoId: string, wasteTypeId: string) =>
  `${tratamientoId}:${wasteTypeId}`;

function toTarifa(row: TarifaRow, sites: DisposalSiteMap): TarifaResiduo {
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
    wasteType: row.wasteType,
    tratamiento: row.tratamiento,
    measurementUnit: row.measurementUnit,
    disposalSite:
      sites.get(pairKey(row.tratamientoId, row.wasteTypeId)) ?? null,
  };
}

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  return value === null ? null : new Date(value);
}

@Injectable()
export class PrismaTarifaResiduoRepository implements TarifaResiduoRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  private async loadSites(
    rows: { tratamientoId: string; wasteTypeId: string }[],
  ): Promise<DisposalSiteMap> {
    const map: DisposalSiteMap = new Map();
    if (rows.length === 0) return map;
    const links = await this.prisma.tratamientoTipoResiduo.findMany({
      where: {
        OR: rows.map((row) => ({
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
    const row = await this.prisma.tarifaResiduo.create({
      data: {
        organizationId,
        name: dto.name,
        wasteTypeId: dto.wasteTypeId,
        tratamientoId: dto.tratamientoId,
        measurementUnitId: dto.measurementUnitId,
        value: dto.value,
        annualIncreasePercent: dto.annualIncreasePercent,
        status: dto.status,
        expiresAt: toDate(dto.expiresAt) ?? null,
        valueUpdatedAt: new Date(),
      },
      include: tarifaInclude,
    });
    return this.hydrateOne(row);
  }

  async findAll(
    organizationId: string,
    query: TarifaListQuery,
  ): Promise<TarifaResiduoPage> {
    const where: Prisma.TarifaResiduoWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.tarifaResiduo.findMany({
        where,
        include: tarifaInclude,
        orderBy: { createdAt: 'asc' },
        take: query.limit,
        skip: query.offset ?? 0,
      }),
      this.prisma.tarifaResiduo.count({ where }),
    ]);
    return { items: await this.hydrate(rows), total };
  }

  async findById(id: string): Promise<TarifaResiduo | null> {
    const row = await this.prisma.tarifaResiduo.findUnique({
      where: { id, deletedAt: null },
      include: tarifaInclude,
    });
    return row ? this.hydrateOne(row) : null;
  }

  async findByName(
    organizationId: string,
    name: string,
  ): Promise<TarifaResiduo | null> {
    const row = await this.prisma.tarifaResiduo.findFirst({
      where: { organizationId, name, deletedAt: null },
      include: tarifaInclude,
    });
    return row ? this.hydrateOne(row) : null;
  }

  async findByCombination(
    organizationId: string,
    wasteTypeId: string,
    tratamientoId: string,
    measurementUnitId: string,
  ): Promise<TarifaResiduo | null> {
    const row = await this.prisma.tarifaResiduo.findFirst({
      where: {
        organizationId,
        wasteTypeId,
        tratamientoId,
        measurementUnitId,
        deletedAt: null,
      },
      include: tarifaInclude,
    });
    return row ? this.hydrateOne(row) : null;
  }

  async update(id: string, dto: UpdateTarifaResiduo): Promise<TarifaResiduo> {
    const valueChanged =
      dto.value !== undefined &&
      (
        await this.prisma.tarifaResiduo.findUnique({ where: { id } })
      )?.value.toNumber() !== dto.value;

    const row = await this.prisma.tarifaResiduo.update({
      where: { id },
      data: {
        name: dto.name,
        value: dto.value,
        annualIncreasePercent: dto.annualIncreasePercent,
        status: dto.status,
        wasteTypeId: dto.wasteTypeId,
        tratamientoId: dto.tratamientoId,
        measurementUnitId: dto.measurementUnitId,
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
    const row = await this.prisma.tarifaResiduo.update({
      where: { id },
      data: { status },
      include: tarifaInclude,
    });
    return this.hydrateOne(row);
  }

  async remove(id: string): Promise<TarifaResiduo> {
    const row = await this.prisma.tarifaResiduo.update({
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
    const tarifaWhere: Prisma.TarifaResiduoWhereInput = {
      organizationId,
      deletedAt: null,
      status: 'ACTIVA',
      ...(filter.wasteTypeId ? { wasteTypeId: filter.wasteTypeId } : {}),
      ...(filter.tratamientoId ? { tratamientoId: filter.tratamientoId } : {}),
    };
    const unitInclude = {
      measurementUnit: { select: { name: true } },
    } as const;

    if (clientId) {
      const assignments = await this.prisma.clienteTarifaResiduo.findMany({
        where: { clientId, tarifaResiduo: tarifaWhere },
        include: { tarifaResiduo: { include: unitInclude } },
        orderBy: { createdAt: 'asc' },
      });
      const result = assignments
        .filter(
          (row) =>
            isClientTariffInRange(row, today) &&
            !isTariffExpired(row.tarifaResiduo.expiresAt, today),
        )
        .map((row) => ({
          id: row.tarifaResiduo.id,
          name: row.tarifaResiduo.name,
          value:
            row.negotiatedValue !== null
              ? row.negotiatedValue.toNumber()
              : row.tarifaResiduo.value.toNumber(),
          listValue: row.tarifaResiduo.value.toNumber(),
          wasteTypeId: row.tarifaResiduo.wasteTypeId,
          tratamientoId: row.tarifaResiduo.tratamientoId,
          measurementUnitId: row.tarifaResiduo.measurementUnitId,
          measurementUnitName: row.tarifaResiduo.measurementUnit.name,
          isNegotiated: row.negotiatedValue !== null,
        }));
      if (result.length > 0) return result;
    }

    const rows = await this.prisma.tarifaResiduo.findMany({
      where: tarifaWhere,
      include: unitInclude,
      orderBy: { name: 'asc' },
    });
    return rows
      .filter((row) => !isTariffExpired(row.expiresAt, today))
      .map((row) => ({
        id: row.id,
        name: row.name,
        value: row.value.toNumber(),
        listValue: row.value.toNumber(),
        wasteTypeId: row.wasteTypeId,
        tratamientoId: row.tratamientoId,
        measurementUnitId: row.measurementUnitId,
        measurementUnitName: row.measurementUnit.name,
        isNegotiated: false,
      }));
  }

  private toAssignment(
    row: Prisma.ClienteTarifaResiduoGetPayload<{
      include: { tarifaResiduo: { include: typeof tarifaInclude } };
    }>,
    sites: DisposalSiteMap,
  ): ClienteTarifaResiduoWithTarifa {
    return {
      id: row.id,
      clientId: row.clientId,
      tarifaResiduoId: row.tarifaResiduoId,
      negotiatedValue:
        row.negotiatedValue === null ? null : row.negotiatedValue.toNumber(),
      validFrom: row.validFrom,
      validUntil: row.validUntil,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      tarifaResiduo: toTarifa(row.tarifaResiduo, sites),
    };
  }

  async listByClient(
    clientId: string,
  ): Promise<ClienteTarifaResiduoWithTarifa[]> {
    const rows = await this.prisma.clienteTarifaResiduo.findMany({
      where: { clientId },
      include: { tarifaResiduo: { include: tarifaInclude } },
      orderBy: { createdAt: 'asc' },
    });
    const sites = await this.loadSites(rows.map((row) => row.tarifaResiduo));
    return rows.map((row) => this.toAssignment(row, sites));
  }

  async findAssignment(
    clientId: string,
    tarifaResiduoId: string,
  ): Promise<ClienteTarifaResiduoWithTarifa | null> {
    const row = await this.prisma.clienteTarifaResiduo.findUnique({
      where: { clientId_tarifaResiduoId: { clientId, tarifaResiduoId } },
      include: { tarifaResiduo: { include: tarifaInclude } },
    });
    if (!row) return null;
    const sites = await this.loadSites([row.tarifaResiduo]);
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
    const row = await this.prisma.clienteTarifaResiduo.upsert({
      where: {
        clientId_tarifaResiduoId: {
          clientId,
          tarifaResiduoId: dto.tarifaResiduoId,
        },
      },
      create: { clientId, tarifaResiduoId: dto.tarifaResiduoId, ...values },
      update: values,
      include: { tarifaResiduo: { include: tarifaInclude } },
    });
    const sites = await this.loadSites([row.tarifaResiduo]);
    return this.toAssignment(row, sites);
  }

  async unassignFromClient(
    clientId: string,
    tarifaResiduoId: string,
  ): Promise<void> {
    await this.prisma.clienteTarifaResiduo.delete({
      where: { clientId_tarifaResiduoId: { clientId, tarifaResiduoId } },
    });
  }
}
