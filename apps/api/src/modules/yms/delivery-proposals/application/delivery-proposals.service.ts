import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Observable } from 'rxjs';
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
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { atVehiclePosition } from '../../../../common/http/vehicle-position-error';
import { ClientRecurringDeliveriesService } from '../../../tms/fixed-routes/application/client-recurring-deliveries.service';
import { ClientDeliveriesService } from '../../../tms/scheduled-services/application/client-deliveries.service';
import { DeliveryWindowsService } from '../../../tms/scheduled-services/application/delivery-windows.service';
import { WasteRequestsService } from '../../../pom/waste-requests/application/waste-requests.service';
import { DeliveryEligibilityService } from './delivery-eligibility.service';
import { DeliveryProposalNotifier } from './delivery-proposal-notifier.service';
import {
  DeliveryProposalStore,
  type ProposalRow,
} from './delivery-proposal-store.service';
import { RealtimeEventsService } from '../../../core/realtime/realtime-events.service';

type FinalWaste = {
  wasteTypeId: string;
  quantity: number | null;
  measurementUnitId: string | null;
};

type FinalTrip = {
  tripId: string;
  vehicleId: string;
  driverId: string;
  date: string | null;
  time: string;
  windowEndDate: string | null;
  windowEndTime: string | null;
  wastes: FinalWaste[];
};

type FinalRecurrence = {
  weekdays: WeekdayCode[];
  startDate: string | null;
  endDate: string | null;
};

type ApprovalOutcome = {
  scheduledServiceIds?: string[];
  deliveryWindowIds?: string[];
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
    private readonly deliveryWindows: DeliveryWindowsService,
    private readonly realtime: RealtimeEventsService,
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
      awaitingSiesa:
        (await this.prisma.order.count({
          where: {
            id: row.wasteRequestId,
            organizationId,
            workflowState: {
              outgoing: { some: { action: 'ERP_CLIENT_CREATED' } },
            },
          },
        })) > 0,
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
    if (row.trips.length === 0) {
      throw new BadRequestException('La programación no tiene vehículos.');
    }
    const adjustments = new Map(
      (dto.trips ?? []).map((adjustment) => [adjustment.position, adjustment]),
    );
    const finals: FinalTrip[] = row.trips.map((trip) => {
      const adjustment = adjustments.get(trip.position);
      return {
        tripId: trip.id,
        vehicleId: adjustment?.vehicleId ?? trip.vehicleId,
        driverId: adjustment?.driverId ?? trip.driverId ?? '',
        date: adjustment?.date ?? isoDate(trip.serviceDate),
        time: adjustment?.time ?? trip.serviceTime ?? '',
        windowEndDate: adjustment?.windowEndDate ?? isoDate(trip.windowEndDate),
        windowEndTime: adjustment?.windowEndTime ?? trip.windowEndTime,
        wastes: trip.wastes.map((waste) => ({
          wasteTypeId: waste.wasteTypeId,
          quantity:
            waste.declaredQuantity === null
              ? null
              : Number(waste.declaredQuantity),
          measurementUnitId: waste.measurementUnitId,
        })),
      };
    });
    const recurrence: FinalRecurrence = {
      weekdays: dto.weekdays ?? (row.recurringWeekdays as WeekdayCode[]),
      startDate: dto.startDate ?? isoDate(row.recurringFrom),
      endDate: dto.endDate ?? isoDate(row.recurringTo),
    };
    const usesWindow =
      row.kind === 'ENTREGA_SOLICITUD' && !row.replacesScheduledServiceId;
    for (const [index, final] of finals.entries()) {
      await atVehiclePosition(index, finals.length, () => {
        if (!final.driverId) {
          throw new BadRequestException(
            'Selecciona el conductor de la entrega.',
          );
        }
        if (!final.time) throw new BadRequestException('Selecciona la hora.');
        if (row.kind !== 'ENTREGA_RECURRENTE' && !final.date) {
          throw new BadRequestException('Selecciona la fecha.');
        }
        if (usesWindow) {
          if (!final.windowEndDate) {
            throw new BadRequestException('Selecciona la fecha hasta.');
          }
          if (!final.windowEndTime) {
            throw new BadRequestException('Selecciona la hora fin.');
          }
        }
        return Promise.resolve();
      });
    }
    if (row.kind === 'ENTREGA_RECURRENTE') {
      if (
        !recurrence.startDate ||
        !recurrence.endDate ||
        recurrence.weekdays.length === 0
      ) {
        throw new BadRequestException('Indica días y vigencia.');
      }
      if (recurrence.endDate < recurrence.startDate) {
        throw new BadRequestException(
          'La fecha de fin no puede ser anterior a la de inicio.',
        );
      }
    }
    const adjusted =
      row.trips.some((trip, index) => {
        const final = finals[index];
        return (
          final.vehicleId !== trip.proposedVehicleId ||
          final.driverId !== (trip.proposedDriverId ?? '') ||
          final.date !== isoDate(trip.proposedDate) ||
          final.time !== (trip.proposedTime ?? '') ||
          (usesWindow &&
            (final.windowEndDate !== isoDate(trip.proposedWindowEndDate) ||
              final.windowEndTime !== trip.proposedWindowEndTime))
        );
      }) ||
      (row.kind === 'ENTREGA_RECURRENTE' &&
        (!sameDays(recurrence.weekdays, row.recurringWeekdays) ||
          recurrence.startDate !== isoDate(row.recurringFrom) ||
          recurrence.endDate !== isoDate(row.recurringTo)));

    const memberId = await this.memberIdOf(organizationId, actorUserId);
    await this.store.claim(row.id, 'APROBADA', memberId);
    let outcome: ApprovalOutcome;
    try {
      outcome = await this.execute(row, finals, recurrence, actorUserId);
    } catch (error) {
      await this.store.releaseClaim(row.id);
      throw error;
    }
    await this.prisma.$transaction([
      this.prisma.scheduleProposal.update({
        where: { id: row.id },
        data: {
          reviewAdjusted: adjusted,
          ...(row.kind === 'ENTREGA_RECURRENTE'
            ? {
                recurringWeekdays: recurrence.weekdays,
                recurringFrom: dateOnly(recurrence.startDate),
                recurringTo: dateOnly(recurrence.endDate),
              }
            : {}),
          ...(outcome.createdFixedRouteId
            ? { createdFixedRouteId: outcome.createdFixedRouteId }
            : {}),
        },
      }),
      ...finals.map((final, index) => {
        const scheduledServiceId = outcome.scheduledServiceIds?.[index];
        const deliveryWindowId = outcome.deliveryWindowIds?.[index];
        return this.prisma.scheduleProposalItem.update({
          where: { id: final.tripId },
          data: {
            vehicleId: final.vehicleId,
            driverId: final.driverId,
            serviceDate:
              row.kind === 'ENTREGA_RECURRENTE' ? null : dateOnly(final.date),
            serviceTime: final.time,
            ...(usesWindow
              ? {
                  windowEndDate: dateOnly(final.windowEndDate),
                  windowEndTime: final.windowEndTime,
                }
              : {}),
            ...(scheduledServiceId ? { scheduledServiceId } : {}),
            ...(deliveryWindowId ? { deliveryWindowId } : {}),
          },
        });
      }),
    ]);
    const result = await this.detail(organizationId, row.id);
    this.realtime.publishDeliveryProposalUpdate(organizationId);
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
    this.realtime.publishDeliveryProposalUpdate(organizationId);
    await this.notifier.notifyClientDecision(result);
    return result;
  }

  stream(organizationId: string): Observable<MessageEvent> {
    return this.realtime.streamDeliveryProposalUpdates(organizationId);
  }

  private async execute(
    row: ProposalRow,
    finals: FinalTrip[],
    recurrence: FinalRecurrence,
    actorUserId: string,
  ): Promise<ApprovalOutcome> {
    const organizationId = row.organizationId;
    const first = finals[0];

    if (row.kind === 'ENTREGA_SOLICITUD') {
      if (row.replacesDeliveryWindowId) {
        return this.wasteRequests.approveRequestWindowChange(
          row.wasteRequestId,
          organizationId,
          {
            replacesWindowId: row.replacesDeliveryWindowId,
            proposalFolio: row.folio,
            window: {
              vehicleId: first.vehicleId,
              driverId: first.driverId,
              startDate: first.date as string,
              endDate: first.windowEndDate as string,
              startTime: first.time,
              endTime: first.windowEndTime as string,
            },
          },
          actorUserId,
        );
      }
      if (row.replacesScheduledServiceId) {
        await this.assertServiceChangeable(row);
        await this.wasteRequests.rescheduleDelivery(
          row.wasteRequestId,
          organizationId,
          {
            scheduledServiceId: row.replacesScheduledServiceId,
            date: first.date as string,
            time: first.time,
            vehicleId: first.vehicleId,
            driverId: first.driverId,
          },
        );
        return {};
      }
      return this.wasteRequests.approveRequestDelivery(
        row.wasteRequestId,
        organizationId,
        finals.map((final) => ({
          vehicleId: final.vehicleId,
          driverId: final.driverId,
          startDate: final.date as string,
          endDate: final.windowEndDate as string,
          startTime: final.time,
          endTime: final.windowEndTime as string,
          wastes: final.wastes,
        })),
      );
    }

    if (row.kind === 'ENTREGA_ADICIONAL') {
      const dates = finals.map((final) => final.date as string).sort();
      for (const date of dates) this.eligibility.assertNotPast(date);
      const reference = await this.eligibility.requireEligible(
        organizationId,
        row.clientId,
        row.wasteRequestId,
        dates[0],
        dates[dates.length - 1],
      );
      if (row.replacesScheduledServiceId) {
        await this.assertServiceChangeable(row);
        await this.clientDeliveries.rescheduleService({
          serviceId: row.replacesScheduledServiceId,
          organizationId,
          clientId: row.clientId,
          vehicleId: first.vehicleId,
          driverId: first.driverId,
          serviceDate: first.date as string,
          pickupTime: first.time,
          label: null,
          wastes: first.wastes,
        });
        return {};
      }
      for (const [index, final] of finals.entries()) {
        await atVehiclePosition(index, finals.length, () =>
          this.eligibility.assertWastes(
            organizationId,
            reference,
            final.wastes,
          ),
        );
      }
      const scheduled = await this.clientDeliveries.scheduleAdditional({
        organizationId,
        clientId: row.clientId,
        referenceWasteRequestId: reference.id,
        label: `Entrega adicional ${reference.folio}`,
        vehicles: finals.map((final) => ({
          vehicleId: final.vehicleId,
          driverId: final.driverId,
          serviceDate: final.date as string,
          pickupTime: final.time,
          wastes: final.wastes,
        })),
      });
      return { scheduledServiceIds: scheduled.map((service) => service.id) };
    }

    const startDate = recurrence.startDate as string;
    const endDate = recurrence.endDate as string;
    this.eligibility.assertNotPast(startDate);
    const reference = await this.eligibility.requireEligible(
      organizationId,
      row.clientId,
      row.wasteRequestId,
      startDate,
      endDate,
    );
    await this.eligibility.assertWastes(
      organizationId,
      reference,
      first.wastes,
    );
    await this.clientDeliveries.assertFleetOwnership(
      organizationId,
      row.clientId,
      first.vehicleId,
      first.driverId,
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
      weekdays: recurrence.weekdays,
      time: first.time,
      startDate,
      endDate,
      vehicleId: first.vehicleId,
      driverId: first.driverId,
      address: client?.address ?? null,
      wastes: first.wastes.map((waste) => ({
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
        endTime: null,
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
        endTime: null,
        weekdays: route.weekdays,
        startDate: route.startDate,
        endDate: route.endDate,
        status: route.status,
      };
    }
    if (row.replacesDeliveryWindowId) {
      const window = await this.deliveryWindows.findWindow(
        row.organizationId,
        row.replacesDeliveryWindowId,
      );
      if (!window) return null;
      return {
        vehiclePlate: window.vehicle.plate,
        driverName: window.driver.name,
        date: isoDate(window.startDate),
        time: window.startTime,
        endTime: window.endTime,
        weekdays: [],
        startDate: isoDate(window.startDate),
        endDate: isoDate(window.endDate),
        status: window.status,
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
