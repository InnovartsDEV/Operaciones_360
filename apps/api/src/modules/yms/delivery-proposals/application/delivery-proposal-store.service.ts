import { vehicleLabel } from '@repo/shared';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  DELIVERY_PROPOSAL_ALREADY_REVIEWED_MESSAGE,
  DELIVERY_PROPOSAL_HISTORY_DAYS,
  DELIVERY_PROPOSAL_PENDING_EXISTS_MESSAGE,
  formatSequenceCode,
  sequenceScopeKey,
  type DeliveryProposal,
  type DeliveryProposalKind,
  type DeliveryProposalStatus,
  type ListDeliveryProposalsQuery,
  type WeekdayCode,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { nextSequence } from '../../../../common/sequence/next-sequence';
import { getOrganizationSettings } from '../../../../lib/organization-settings';
import { DeliveryProposalNotifier } from './delivery-proposal-notifier.service';
import { RealtimeEventsService } from '../../../core/realtime/realtime-events.service';

export const PROPOSAL_INCLUDE = {
  wasteRequest: { select: { folio: true, status: true } },
  client: { select: { name: true } },
  trips: {
    orderBy: { position: 'asc' },
    include: {
      vehicle: { select: { plate: true, internalCode: true } },
      driver: { select: { name: true } },
      wastes: { include: { wasteType: { select: { name: true } } } },
    },
  },
} satisfies Prisma.ScheduleProposalInclude;

export type ProposalRow = Prisma.ScheduleProposalGetPayload<{
  include: typeof PROPOSAL_INCLUDE;
}>;

export type CreateProposalWaste = {
  wasteTypeId: string;
  quantity: number | null;
  measurementUnitId: string | null;
};

export type CreateProposalInput = {
  organizationId: string;
  clientId: string;
  wasteRequestId: string;
  kind: DeliveryProposalKind;
  proposedByUserId: string;
  observations?: string | null;
  recurringWeekdays?: WeekdayCode[];
  recurringFrom?: string | null;
  recurringTo?: string | null;
  replacesScheduledServiceId?: string | null;
  replacesFixedRouteId?: string | null;
  replacesDeliveryWindowId?: string | null;
  trips: CreateProposalTrip[];
};

export type CreateProposalTrip = {
  vehicleId: string;
  driverId: string | null;
  date: string | null;
  time: string | null;
  windowEndDate?: string | null;
  windowEndTime?: string | null;
  wastes: CreateProposalWaste[];
};

type PrismaLike = Prisma.TransactionClient | PrismaService;

function dateOnly(value: string | null | undefined): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function isoDate(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

const CANCEL_REASON_BY_REQUEST_STATUS = {
  RECHAZADA: 'Solicitud rechazada',
  CERRADA: 'Solicitud cerrada',
  PENDIENTE_COTIZACION: 'Solicitud devuelta a cotización',
} as const;

@Injectable()
export class DeliveryProposalStore {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: DeliveryProposalNotifier,
    private readonly realtime: RealtimeEventsService,
  ) {}

  static async cancelPendingForRequest(
    client: PrismaLike,
    wasteRequestId: string,
    status: 'RECHAZADA' | 'CERRADA' | 'PENDIENTE_COTIZACION',
  ): Promise<number> {
    const where: Prisma.ScheduleProposalWhereInput =
      status === 'RECHAZADA'
        ? { wasteRequestId, status: 'PENDIENTE' }
        : { wasteRequestId, status: 'PENDIENTE', kind: 'ENTREGA_SOLICITUD' };
    const result = await client.scheduleProposal.updateMany({
      where,
      data: {
        status: 'CANCELADA',
        cancelledAt: new Date(),
        cancelReason: CANCEL_REASON_BY_REQUEST_STATUS[status],
      },
    });
    return result.count;
  }

  async create(input: CreateProposalInput): Promise<DeliveryProposal> {
    const isReplacement =
      !!input.replacesScheduledServiceId ||
      !!input.replacesFixedRouteId ||
      !!input.replacesDeliveryWindowId;
    await this.assertNoPending(input);
    let row: ProposalRow;
    try {
      row = await this.prisma.$transaction(async (tx) => {
        const { proposalFolio: format } = await getOrganizationSettings(
          tx,
          input.organizationId,
          'SEQUENCES',
        );
        const now = new Date();
        const number = await nextSequence(
          tx,
          input.organizationId,
          'PROPOSAL_FOLIO',
          1,
          {
            scopeKey: sequenceScopeKey(format, now),
            startAt: format.startAt,
          },
        );
        const folio = formatSequenceCode(format, number, now);
        return tx.scheduleProposal.create({
          data: {
            organizationId: input.organizationId,
            folio,
            wasteRequestId: input.wasteRequestId,
            clientId: input.clientId,
            kind: input.kind,
            status: 'PENDIENTE',
            recurringWeekdays: input.recurringWeekdays ?? [],
            recurringFrom: dateOnly(input.recurringFrom),
            recurringTo: dateOnly(input.recurringTo),
            replacesScheduledServiceId:
              input.replacesScheduledServiceId ?? null,
            replacesFixedRouteId: input.replacesFixedRouteId ?? null,
            replacesDeliveryWindowId: input.replacesDeliveryWindowId ?? null,
            observations: input.observations?.trim() || null,
            proposedByUserId: input.proposedByUserId,
            trips: {
              create: input.trips.map((trip, index) => ({
                position: index + 1,
                vehicleId: trip.vehicleId,
                driverId: trip.driverId,
                serviceDate: dateOnly(trip.date),
                serviceTime: trip.time,
                proposedVehicleId: trip.vehicleId,
                proposedDriverId: trip.driverId,
                proposedDate: dateOnly(trip.date),
                proposedTime: trip.time,
                windowEndDate: dateOnly(trip.windowEndDate),
                windowEndTime: trip.windowEndTime ?? null,
                proposedWindowEndDate: dateOnly(trip.windowEndDate),
                proposedWindowEndTime: trip.windowEndTime ?? null,
                wastes: {
                  create: this.dedupe(trip.wastes).map((waste) => ({
                    wasteTypeId: waste.wasteTypeId,
                    declaredQuantity: waste.quantity,
                    measurementUnitId: waste.measurementUnitId,
                  })),
                },
              })),
            },
          },
          include: PROPOSAL_INCLUDE,
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(DELIVERY_PROPOSAL_PENDING_EXISTS_MESSAGE);
      }
      throw error;
    }
    const [dto] = await this.toDtos([row]);
    this.realtime.publishDeliveryProposalUpdate(input.organizationId);
    await this.notifier.notifyStaff(dto, isReplacement ? 'REEMPLAZO' : 'NUEVA');
    return dto;
  }

  async findRow(
    organizationId: string,
    id: string,
  ): Promise<ProposalRow | null> {
    return this.prisma.scheduleProposal.findFirst({
      where: { id, organizationId },
      include: PROPOSAL_INCLUDE,
    });
  }

  async requireRow(organizationId: string, id: string): Promise<ProposalRow> {
    const row = await this.findRow(organizationId, id);
    if (!row) throw new NotFoundException('Programación no encontrada.');
    return row;
  }

  async list(
    organizationId: string,
    query: ListDeliveryProposalsQuery,
  ): Promise<{ items: DeliveryProposal[]; total: number }> {
    const filters: Prisma.ScheduleProposalWhereInput[] = [];
    if (query.onlyReplacements) {
      filters.push({
        OR: [
          { replacesScheduledServiceId: { not: null } },
          { replacesFixedRouteId: { not: null } },
          { replacesDeliveryWindowId: { not: null } },
        ],
      });
    }
    if (query.search) {
      filters.push({
        OR: [
          { folio: { contains: query.search, mode: 'insensitive' } },
          {
            wasteRequest: {
              folio: { contains: query.search, mode: 'insensitive' },
            },
          },
          {
            client: {
              name: { contains: query.search, mode: 'insensitive' },
            },
          },
        ],
      });
    }
    const where: Prisma.ScheduleProposalWhereInput = {
      organizationId,
      ...(query.tab === 'pending'
        ? { status: 'PENDIENTE' }
        : query.status && query.status !== 'PENDIENTE'
          ? { status: query.status }
          : { status: { not: 'PENDIENTE' } }),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.clientId ? { clientId: query.clientId } : {}),
      ...(query.wasteRequestId ? { wasteRequestId: query.wasteRequestId } : {}),
      ...(filters.length > 0 ? { AND: filters } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.scheduleProposal.findMany({
        where,
        include: PROPOSAL_INCLUDE,
        orderBy: { proposedAt: query.sort === 'oldest' ? 'asc' : 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.scheduleProposal.count({ where }),
    ]);
    return { items: await this.toDtos(rows), total };
  }

  async pendingSummary(organizationId: string): Promise<{
    count: number;
    latest: {
      id: string;
      folio: string;
      clientName: string;
      proposedAt: string;
    } | null;
  }> {
    const where: Prisma.ScheduleProposalWhereInput = {
      organizationId,
      status: 'PENDIENTE',
    };
    const [count, row] = await Promise.all([
      this.prisma.scheduleProposal.count({ where }),
      this.prisma.scheduleProposal.findFirst({
        where,
        orderBy: { proposedAt: 'desc' },
        select: {
          id: true,
          folio: true,
          proposedAt: true,
          client: { select: { name: true } },
        },
      }),
    ]);
    return {
      count,
      latest: row
        ? {
            id: row.id,
            folio: row.folio,
            clientName: row.client.name,
            proposedAt: row.proposedAt.toISOString(),
          }
        : null,
    };
  }

  async listForClient(
    organizationId: string,
    clientId: string,
  ): Promise<DeliveryProposal[]> {
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - DELIVERY_PROPOSAL_HISTORY_DAYS);
    const rows = await this.prisma.scheduleProposal.findMany({
      where: {
        organizationId,
        clientId,
        OR: [{ status: 'PENDIENTE' }, { updatedAt: { gte: since } }],
      },
      include: PROPOSAL_INCLUDE,
      orderBy: { proposedAt: 'desc' },
    });
    return this.toDtos(rows);
  }

  async listForRequest(
    organizationId: string,
    wasteRequestId: string,
  ): Promise<DeliveryProposal[]> {
    const rows = await this.prisma.scheduleProposal.findMany({
      where: { organizationId, wasteRequestId },
      include: PROPOSAL_INCLUDE,
      orderBy: { proposedAt: 'desc' },
    });
    return this.toDtos(rows);
  }

  async currentRequestProposal(
    organizationId: string,
    wasteRequestId: string,
  ): Promise<DeliveryProposal | null> {
    const row = await this.prisma.scheduleProposal.findFirst({
      where: {
        organizationId,
        wasteRequestId,
        kind: 'ENTREGA_SOLICITUD',
        status: { not: 'CANCELADA' },
      },
      include: PROPOSAL_INCLUDE,
      orderBy: { proposedAt: 'desc' },
    });
    if (!row) return null;
    const [dto] = await this.toDtos([row]);
    return dto;
  }

  async cancelByClient(
    organizationId: string,
    clientId: string,
    id: string,
    reason: string | null,
  ): Promise<DeliveryProposal> {
    const row = await this.prisma.scheduleProposal.findFirst({
      where: { id, organizationId, clientId },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Programación no encontrada.');
    const updated = await this.prisma.scheduleProposal.updateMany({
      where: { id, status: 'PENDIENTE' },
      data: {
        status: 'CANCELADA',
        cancelledAt: new Date(),
        cancelReason: reason?.trim() || null,
      },
    });
    if (updated.count === 0) {
      throw new ConflictException(DELIVERY_PROPOSAL_ALREADY_REVIEWED_MESSAGE);
    }
    const [dto] = await this.toDtos([
      await this.requireRow(organizationId, id),
    ]);
    this.realtime.publishDeliveryProposalUpdate(organizationId);
    await this.notifier.notifyStaff(dto, 'CANCELADA', dto.cancelReason);
    return dto;
  }

  async claim(
    id: string,
    to: Extract<DeliveryProposalStatus, 'APROBADA' | 'RECHAZADA'>,
    reviewedByMemberId: string | null,
    rejectionReason: string | null = null,
  ): Promise<void> {
    const updated = await this.prisma.scheduleProposal.updateMany({
      where: { id, status: 'PENDIENTE' },
      data: {
        status: to,
        reviewedByMemberId,
        reviewedAt: new Date(),
        rejectionReason,
      },
    });
    if (updated.count === 0) {
      throw new ConflictException(DELIVERY_PROPOSAL_ALREADY_REVIEWED_MESSAGE);
    }
  }

  async releaseClaim(id: string): Promise<void> {
    await this.prisma.scheduleProposal.updateMany({
      where: { id, status: 'APROBADA' },
      data: {
        status: 'PENDIENTE',
        reviewedByMemberId: null,
        reviewedAt: null,
        reviewAdjusted: false,
      },
    });
  }

  async toDtos(rows: ProposalRow[]): Promise<DeliveryProposal[]> {
    if (rows.length === 0) return [];
    const trips = rows.flatMap((row) => row.trips);
    const vehicleIds = new Set(trips.map((trip) => trip.proposedVehicleId));
    const driverIds = new Set(
      trips
        .map((trip) => trip.proposedDriverId)
        .filter((id): id is string => !!id),
    );
    const unitIds = new Set(
      trips.flatMap((trip) =>
        trip.wastes
          .map((waste) => waste.measurementUnitId)
          .filter((id): id is string => !!id),
      ),
    );
    const memberIds = new Set(
      rows
        .map((row) => row.reviewedByMemberId)
        .filter((id): id is string => !!id),
    );
    const [vehicles, drivers, units, members] = await Promise.all([
      this.prisma.vehicle.findMany({
        where: { id: { in: [...vehicleIds] } },
        select: { id: true, plate: true, internalCode: true },
      }),
      driverIds.size
        ? this.prisma.driver.findMany({
            where: { id: { in: [...driverIds] } },
            select: { id: true, name: true },
          })
        : Promise.resolve([] as { id: string; name: string }[]),
      unitIds.size
        ? this.prisma.parameter.findMany({
            where: { id: { in: [...unitIds] } },
            select: { id: true, name: true },
          })
        : Promise.resolve([] as { id: string; name: string }[]),
      memberIds.size
        ? this.prisma.member.findMany({
            where: { id: { in: [...memberIds] } },
            select: { id: true, user: { select: { name: true } } },
          })
        : Promise.resolve([] as { id: string; user: { name: string } }[]),
    ]);
    const plates = new Map(vehicles.map((v) => [v.id, vehicleLabel(v)]));
    const driverNames = new Map(drivers.map((d) => [d.id, d.name]));
    const unitNames = new Map(units.map((u) => [u.id, u.name]));
    const memberNames = new Map(members.map((m) => [m.id, m.user.name]));

    return rows.map((row) => ({
      id: row.id,
      folio: row.folio,
      kind: row.kind,
      status: row.status,
      isReplacement:
        !!row.replacesScheduledServiceId ||
        !!row.replacesFixedRouteId ||
        !!row.replacesDeliveryWindowId,
      wasteRequestId: row.wasteRequestId,
      wasteRequestFolio: row.wasteRequest.folio,
      clientId: row.clientId,
      clientName: row.client.name,
      recurringWeekdays: row.recurringWeekdays as WeekdayCode[],
      recurringFrom: isoDate(row.recurringFrom),
      recurringTo: isoDate(row.recurringTo),
      replacesScheduledServiceId: row.replacesScheduledServiceId,
      replacesFixedRouteId: row.replacesFixedRouteId,
      replacesDeliveryWindowId: row.replacesDeliveryWindowId,
      createdFixedRouteId: row.createdFixedRouteId,
      observations: row.observations,
      proposedAt: row.proposedAt.toISOString(),
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      reviewedByName: row.reviewedByMemberId
        ? (memberNames.get(row.reviewedByMemberId) ?? null)
        : null,
      reviewAdjusted: row.reviewAdjusted,
      rejectionReason: row.rejectionReason,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      cancelReason: row.cancelReason,
      trips: row.trips.map((trip) => ({
        id: trip.id,
        position: trip.position,
        vehicleId: trip.vehicleId,
        vehiclePlate: vehicleLabel(trip.vehicle),
        driverId: trip.driverId,
        driverName: trip.driver?.name ?? null,
        date: isoDate(trip.serviceDate),
        time: trip.serviceTime,
        proposedVehicleId: trip.proposedVehicleId,
        proposedVehiclePlate: plates.get(trip.proposedVehicleId) ?? '',
        proposedDriverId: trip.proposedDriverId,
        proposedDriverName: trip.proposedDriverId
          ? (driverNames.get(trip.proposedDriverId) ?? null)
          : null,
        proposedDate: isoDate(trip.proposedDate),
        proposedTime: trip.proposedTime,
        windowEndDate: isoDate(trip.windowEndDate),
        windowEndTime: trip.windowEndTime,
        proposedWindowEndDate: isoDate(trip.proposedWindowEndDate),
        proposedWindowEndTime: trip.proposedWindowEndTime,
        scheduledServiceId: trip.scheduledServiceId,
        deliveryWindowId: trip.deliveryWindowId,
        wastes: trip.wastes.map((waste) => ({
          wasteTypeId: waste.wasteTypeId,
          wasteTypeName: waste.wasteType.name,
          quantity:
            waste.declaredQuantity === null
              ? null
              : Number(waste.declaredQuantity),
          measurementUnitId: waste.measurementUnitId,
          measurementUnitName: waste.measurementUnitId
            ? (unitNames.get(waste.measurementUnitId) ?? null)
            : null,
        })),
      })),
    }));
  }

  private async assertNoPending(input: CreateProposalInput): Promise<void> {
    const where: Prisma.ScheduleProposalWhereInput | null =
      input.replacesScheduledServiceId
        ? {
            status: 'PENDIENTE',
            replacesScheduledServiceId: input.replacesScheduledServiceId,
          }
        : input.replacesFixedRouteId
          ? {
              status: 'PENDIENTE',
              replacesFixedRouteId: input.replacesFixedRouteId,
            }
          : input.replacesDeliveryWindowId
            ? {
                status: 'PENDIENTE',
                replacesDeliveryWindowId: input.replacesDeliveryWindowId,
              }
            : input.kind === 'ENTREGA_SOLICITUD'
              ? {
                  status: 'PENDIENTE',
                  kind: 'ENTREGA_SOLICITUD',
                  wasteRequestId: input.wasteRequestId,
                  replacesScheduledServiceId: null,
                  replacesDeliveryWindowId: null,
                }
              : null;
    if (!where) return;
    const existing = await this.prisma.scheduleProposal.count({
      where,
    });
    if (existing > 0) {
      throw new ConflictException(DELIVERY_PROPOSAL_PENDING_EXISTS_MESSAGE);
    }
  }

  private dedupe(wastes: CreateProposalWaste[]): CreateProposalWaste[] {
    const byType = new Map<string, CreateProposalWaste>();
    for (const waste of wastes) {
      if (!byType.has(waste.wasteTypeId)) byType.set(waste.wasteTypeId, waste);
    }
    return [...byType.values()];
  }
}
