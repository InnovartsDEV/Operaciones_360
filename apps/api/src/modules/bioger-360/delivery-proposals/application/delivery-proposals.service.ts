import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  DELIVERY_PROPOSAL_ALREADY_REVIEWED_MESSAGE,
  DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE,
  type ApproveDeliveryProposal,
  type DeliveryProposalCurrent,
  type DeliveryProposalDetail,
  type DeliveryProposalPage,
  type DeliveryProposalPendingCount,
  type ListDeliveryProposalsQuery,
  type WeekdayCode,
} from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { ClientRecurringDeliveriesService } from '../../../route-scheduling/fixed-routes/application/client-recurring-deliveries.service';
import { ClientDeliveriesService } from '../../../route-scheduling/scheduled-services/application/client-deliveries.service';
import { WasteRequestsService } from '../../waste-requests/application/waste-requests.service';
import { DeliveryEligibilityService } from './delivery-eligibility.service';
import { DeliveryProposalNotifier } from './delivery-proposal-notifier.service';
import {
  DeliveryProposalStore,
  type ProposalRow,
} from './delivery-proposal-store.service';

type FinalValues = {
  vehicleId: string;
  driverId: string;
  date: string | null;
  time: string;
  weekdays: WeekdayCode[];
  startDate: string | null;
  endDate: string | null;
};

type ApprovalOutcome = {
  scheduledServiceId?: string | null;
  createdFixedRouteId?: string | null;
};

function isoDate(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

function dateOnly(value: string | null): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function sameDays(a: string[], b: string[]): boolean {
  return [...a].sort().join(',') === [...b].sort().join(',');
}

@Injectable()
export class DeliveryProposalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: DeliveryProposalStore,
    private readonly notifier: DeliveryProposalNotifier,
    private readonly eligibility: DeliveryEligibilityService,
    private readonly wasteRequests: WasteRequestsService,
    private readonly clientDeliveries: ClientDeliveriesService,
    private readonly recurring: ClientRecurringDeliveriesService,
  ) {}

  async list(
    organizationId: string,
    query: ListDeliveryProposalsQuery,
  ): Promise<DeliveryProposalPage> {
    const { items, total } = await this.store.list(organizationId, query);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async pendingCount(
    organizationId: string,
  ): Promise<DeliveryProposalPendingCount> {
    return this.store.pendingSummary(organizationId);
  }

  async detail(
    organizationId: string,
    id: string,
  ): Promise<DeliveryProposalDetail> {
    const row = await this.store.requireRow(organizationId, id);
    const [dto] = await this.store.toDtos([row]);
    return {
      ...dto,
      current: await this.currentOf(row),
      awaitingSiesa: row.wasteRequest.status === 'PENDIENTE_CREACION_SIESA',
    };
  }

  async approve(
    organizationId: string,
    id: string,
    dto: ApproveDeliveryProposal,
    actorUserId: string,
  ): Promise<DeliveryProposalDetail> {
    const row = await this.store.requireRow(organizationId, id);
    if (row.status !== 'PENDIENTE') {
      throw new ConflictException(DELIVERY_PROPOSAL_ALREADY_REVIEWED_MESSAGE);
    }
    const trip = row.trips[0];
    if (!trip)
      throw new BadRequestException('La programación no tiene viajes.');
    const final: FinalValues = {
      vehicleId: dto.vehicleId ?? trip.vehicleId,
      driverId: dto.driverId ?? trip.driverId ?? '',
      date: dto.date ?? isoDate(trip.serviceDate),
      time: dto.time ?? trip.serviceTime ?? '',
      weekdays: dto.weekdays ?? (row.recurringWeekdays as WeekdayCode[]),
      startDate: dto.startDate ?? isoDate(row.recurringFrom),
      endDate: dto.endDate ?? isoDate(row.recurringTo),
    };
    if (!final.driverId) {
      throw new BadRequestException('Selecciona el conductor de la entrega.');
    }
    if (!final.time) throw new BadRequestException('Selecciona la hora.');
    if (row.kind === 'ENTREGA_RECURRENTE') {
      if (!final.startDate || !final.endDate || final.weekdays.length === 0) {
        throw new BadRequestException('Indica días y vigencia.');
      }
      if (final.endDate < final.startDate) {
        throw new BadRequestException(
          'La fecha de fin no puede ser anterior a la de inicio.',
        );
      }
    } else if (!final.date) {
      throw new BadRequestException('Selecciona la fecha.');
    }
    const adjusted =
      final.vehicleId !== trip.proposedVehicleId ||
      final.driverId !== (trip.proposedDriverId ?? '') ||
      final.date !== isoDate(trip.proposedDate) ||
      final.time !== (trip.proposedTime ?? '') ||
      (row.kind === 'ENTREGA_RECURRENTE' &&
        (!sameDays(final.weekdays, row.recurringWeekdays) ||
          final.startDate !== isoDate(row.recurringFrom) ||
          final.endDate !== isoDate(row.recurringTo)));

    const memberId = await this.memberIdOf(organizationId, actorUserId);
    await this.store.claim(row.id, 'APROBADA', memberId);
    let outcome: ApprovalOutcome;
    try {
      outcome = await this.execute(row, final, actorUserId);
    } catch (error) {
      await this.store.releaseClaim(row.id);
      throw error;
    }
    await this.prisma.$transaction([
      this.prisma.wasteRequestDeliveryProposal.update({
        where: { id: row.id },
        data: {
          reviewAdjusted: adjusted,
          ...(row.kind === 'ENTREGA_RECURRENTE'
            ? {
                recurringWeekdays: final.weekdays,
                recurringFrom: dateOnly(final.startDate),
                recurringTo: dateOnly(final.endDate),
              }
            : {}),
          ...(outcome.createdFixedRouteId
            ? { createdFixedRouteId: outcome.createdFixedRouteId }
            : {}),
        },
      }),
      this.prisma.wasteRequestDeliveryProposalTrip.update({
        where: { id: trip.id },
        data: {
          vehicleId: final.vehicleId,
          driverId: final.driverId,
          serviceDate:
            row.kind === 'ENTREGA_RECURRENTE' ? null : dateOnly(final.date),
          serviceTime: final.time,
          ...(outcome.scheduledServiceId
            ? { scheduledServiceId: outcome.scheduledServiceId }
            : {}),
        },
      }),
    ]);
    const result = await this.detail(organizationId, row.id);
    await this.notifier.notifyClientDecision(result);
    return result;
  }

  async reject(
    organizationId: string,
    id: string,
    reason: string,
    actorUserId: string,
  ): Promise<DeliveryProposalDetail> {
    const row = await this.store.requireRow(organizationId, id);
    if (row.status !== 'PENDIENTE') {
      throw new ConflictException(DELIVERY_PROPOSAL_ALREADY_REVIEWED_MESSAGE);
    }
    const memberId = await this.memberIdOf(organizationId, actorUserId);
    await this.store.claim(row.id, 'RECHAZADA', memberId, reason.trim());
    const result = await this.detail(organizationId, row.id);
    await this.notifier.notifyClientDecision(result);
    return result;
  }

  private async execute(
    row: ProposalRow,
    final: FinalValues,
    actorUserId: string,
  ): Promise<ApprovalOutcome> {
    const organizationId = row.organizationId;
    const wastes = row.trips[0].wastes.map((waste) => ({
      wasteTypeId: waste.wasteTypeId,
      quantity:
        waste.declaredQuantity === null ? null : Number(waste.declaredQuantity),
      measurementUnitId: waste.measurementUnitId,
    }));

    if (row.kind === 'ENTREGA_SOLICITUD') {
      const delivery = {
        date: final.date as string,
        time: final.time,
        vehicleId: final.vehicleId,
        driverId: final.driverId,
      };
      if (row.replacesScheduledServiceId) {
        await this.assertServiceChangeable(row);
        await this.wasteRequests.rescheduleDelivery(
          row.wasteRequestId,
          organizationId,
          delivery,
          actorUserId,
        );
        return {};
      }
      return this.wasteRequests.approveRequestDelivery(
        row.wasteRequestId,
        organizationId,
        delivery,
        actorUserId,
      );
    }

    if (row.kind === 'ENTREGA_ADICIONAL') {
      const date = final.date as string;
      this.eligibility.assertNotPast(date);
      const reference = await this.eligibility.requireEligible(
        organizationId,
        row.clientId,
        row.wasteRequestId,
        date,
        date,
      );
      if (row.replacesScheduledServiceId) {
        await this.assertServiceChangeable(row);
        await this.clientDeliveries.rescheduleService({
          serviceId: row.replacesScheduledServiceId,
          organizationId,
          clientId: row.clientId,
          vehicleId: final.vehicleId,
          driverId: final.driverId,
          serviceDate: date,
          pickupTime: final.time,
          label: null,
          wastes,
        });
        return {};
      }
      await this.eligibility.assertWastes(organizationId, reference, wastes);
      const scheduled = await this.clientDeliveries.scheduleAdditional({
        organizationId,
        clientId: row.clientId,
        referenceWasteRequestId: reference.id,
        vehicleId: final.vehicleId,
        driverId: final.driverId,
        serviceDate: date,
        pickupTime: final.time,
        label: `Entrega adicional ${reference.folio}`,
        wastes,
      });
      return { scheduledServiceId: scheduled.id };
    }

    const startDate = final.startDate as string;
    const endDate = final.endDate as string;
    this.eligibility.assertNotPast(startDate);
    const reference = await this.eligibility.requireEligible(
      organizationId,
      row.clientId,
      row.wasteRequestId,
      startDate,
      endDate,
    );
    await this.eligibility.assertWastes(organizationId, reference, wastes);
    await this.clientDeliveries.assertFleetOwnership(
      organizationId,
      row.clientId,
      final.vehicleId,
      final.driverId,
    );
    if (row.replacesFixedRouteId) {
      const current = await this.recurring.findRoute(
        organizationId,
        row.clientId,
        row.replacesFixedRouteId,
      );
      if (!current || current.status === 'TERMINADA') {
        throw new ConflictException(DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE);
      }
      await this.recurring.endBefore(
        organizationId,
        row.clientId,
        row.replacesFixedRouteId,
        startDate,
      );
    }
    const client = await this.prisma.client.findUnique({
      where: { id: row.clientId },
      select: { address: true },
    });
    const created = await this.recurring.create({
      organizationId,
      clientId: row.clientId,
      referenceWasteRequestId: reference.id,
      name: `Entregas ${reference.folio}`,
      weekdays: final.weekdays,
      time: final.time,
      startDate,
      endDate,
      vehicleId: final.vehicleId,
      driverId: final.driverId,
      address: client?.address ?? null,
      wastes: wastes.map((waste) => ({
        wasteTypeId: waste.wasteTypeId,
        quantity: waste.quantity as number,
        measurementUnitId: waste.measurementUnitId as string,
      })),
    });
    return { createdFixedRouteId: created.id };
  }

  private async assertServiceChangeable(row: ProposalRow): Promise<void> {
    const snapshot = await this.clientDeliveries.findClientDeliveryService(
      row.organizationId,
      row.clientId,
      row.replacesScheduledServiceId as string,
    );
    if (!snapshot || !snapshot.changeable) {
      throw new ConflictException(DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE);
    }
  }

  private async currentOf(
    row: ProposalRow,
  ): Promise<DeliveryProposalCurrent | null> {
    if (row.replacesScheduledServiceId) {
      const snapshot = await this.clientDeliveries.findClientDeliveryService(
        row.organizationId,
        row.clientId,
        row.replacesScheduledServiceId,
      );
      if (!snapshot) return null;
      return {
        vehiclePlate: snapshot.vehiclePlate,
        driverName: snapshot.driverName,
        date: snapshot.serviceDate,
        time: snapshot.pickupTime,
        weekdays: [],
        startDate: null,
        endDate: null,
        status: snapshot.status,
      };
    }
    if (row.replacesFixedRouteId) {
      const route = await this.recurring.findRoute(
        row.organizationId,
        row.clientId,
        row.replacesFixedRouteId,
      );
      if (!route) return null;
      return {
        vehiclePlate: route.vehiclePlate,
        driverName: route.driverName,
        date: null,
        time: route.time,
        weekdays: route.weekdays,
        startDate: route.startDate,
        endDate: route.endDate,
        status: route.status,
      };
    }
    return null;
  }

  private async memberIdOf(
    organizationId: string,
    userId: string,
  ): Promise<string | null> {
    const member = await this.prisma.member.findFirst({
      where: { organizationId, userId },
      select: { id: true },
    });
    return member?.id ?? null;
  }
}
