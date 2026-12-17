import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  DELIVERY_WINDOW_COMPLETED_REASON,
  WASTE_REQUEST_DEFAULT_CLOSE_TOLERANCE_PERCENT,
  ORDER_IN_PROGRESS_CATEGORIES,
  unitFactor,
  type WasteRequestProgress,
  type WasteRequestProgressNotice,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { recordOrderStatusChange } from '../../order-workflow/infrastructure/order-status-history';
import { AuditLogService } from '../../../core/audit/application/audit-log.service';
import {
  computeProgress,
  decideProgressActions,
  progressFromTotals,
  requestedKgOf,
  type ComputedProgress,
  type ProgressEntryInput,
} from '../domain/waste-request-progress';
import { isModuleEnabled } from '../../../../lib/organization-modules';
import type { ServiceCompletionReason } from '../../../tms/domain/ports/service-completion.port';
import { WasteRequestNotificationsService } from './waste-request-notifications.service';
import { DeliveryWindowsService } from '../../../tms/scheduled-services/application/delivery-windows.service';

type StoredProgressRequest = {
  id: string;
  organizationId: string;
  deliveredKg: number;
  progressUpdatedAt: Date | null;
  items: {
    id: string;
    wasteTypeId: string;
    wasteType: { name: string } | null;
    requestedKg: number | null;
    deliveredKg: number;
  }[];
};

type ProgressSnapshot = {
  progress: ComputedProgress;
  activeServices: number;
  pendingServices: number;
  weighing: boolean;
};

export type ProgressRecomputeContext = {
  ticketNumber?: number | null;
  tripId?: string | null;
  reason?: ServiceCompletionReason;
};

import {
  OrderTransitions,
  type ResolvedOrderTransition,
} from '../../order-workflow/application/order-transitions.service';

@Injectable()
export class WasteRequestProgressService {
  private readonly logger = new Logger('App - WasteRequestProgress');

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogService: AuditLogService,
    private readonly notifications: WasteRequestNotificationsService,
    private readonly transitions: OrderTransitions,
    @Optional()
    private readonly deliveryWindows?: DeliveryWindowsService,
  ) {}

  async recomputeForServices(input: {
    organizationId: string;
    serviceIds: string[];
    tripId: string | null;
    ticketNumber: number | null;
    reason?: ServiceCompletionReason;
  }): Promise<void> {
    if (input.serviceIds.length === 0) return;
    const services = await this.prisma.tripStop.findMany({
      where: { id: { in: input.serviceIds }, externalRequestId: { not: null } },
      select: { externalRequestId: true },
    });
    const requestIds = [
      ...new Set(
        services
          .map((service) => service.externalRequestId)
          .filter((id): id is string => id !== null),
      ),
    ];
    for (const requestId of requestIds) {
      await this.recompute(input.organizationId, requestId, {
        ticketNumber: input.ticketNumber,
        tripId: input.tripId,
        reason: input.reason,
      });
    }
  }

  async recompute(
    organizationId: string,
    wasteRequestId: string,
    context: ProgressRecomputeContext = {},
  ): Promise<void> {
    const request = await this.prisma.order.findFirst({
      where: {
        id: wasteRequestId,
        organizationId,
        deletedAt: null,
        workflowState: {
          category: { in: [...ORDER_IN_PROGRESS_CATEGORIES] },
        },
      },
      select: {
        id: true,
        folio: true,
        status: true,
        workflowVersionId: true,
        workflowState: { select: { category: true } },
        pendienteDeProgramacion: true,
        closeSuggestedAt: true,
        overageNotifiedAt: true,
        shortfallNotifiedAt: true,
        requesterName: true,
        clientId: true,
      },
    });
    if (!request) return;

    const { progress, activeServices, pendingServices, weighing } =
      await this.snapshot(organizationId, wasteRequestId);
    const activeWindows = await this.syncDeliveryWindows(
      organizationId,
      wasteRequestId,
      progress,
    );
    const decision = decideProgressActions({
      category: request.workflowState.category,
      offersStartExecution: await this.transitions.offers(
        { ...request, organizationId },
        'START_EXECUTION',
      ),
      pendienteDeProgramacion: request.pendienteDeProgramacion,
      progress,
      hasFinalizedTrip: activeServices > pendingServices,
      activeServices,
      pendingServices,
      activeWindows,
      notified: {
        closeSuggested: request.closeSuggestedAt !== null,
        overage: request.overageNotifiedAt !== null,
        shortfall: request.shortfallNotifiedAt !== null,
      },
    });

    const now = new Date();
    const notified = new Set(decision.notify);
    const execution = decision.startExecution
      ? await this.startExecution(organizationId, request)
      : null;
    const startsExecution = execution !== null;
    const executionReason = !weighing
      ? 'En ejecución: primer servicio completado'
      : context.ticketNumber !== null && context.ticketNumber !== undefined
        ? `En ejecución: primer pesaje finalizado (tiquete N.º ${context.ticketNumber})`
        : 'En ejecución: primer pesaje finalizado';
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
        where: {
          id: wasteRequestId,
          ...(startsExecution
            ? { status: request.status }
            : {
                workflowState: {
                  category: { in: [...ORDER_IN_PROGRESS_CATEGORIES] },
                },
              }),
        },
        data: {
          deliveredKg: progress.deliveredKg,
          progressUpdatedAt: now,
          pendienteDeProgramacion: decision.pendienteDeProgramacion,
          ...(notified.has('CLOSE_SUGGESTED') ? { closeSuggestedAt: now } : {}),
          ...(notified.has('OVERAGE') ? { overageNotifiedAt: now } : {}),
          ...(notified.has('SHORTFALL') || notified.has('ALL_WEIGHED')
            ? { shortfallNotifiedAt: now }
            : pendingServices > 0
              ? { shortfallNotifiedAt: null }
              : {}),
          ...(startsExecution
            ? {
                status: execution.to,
                statusReason: executionReason,
                statusChangedAt: now,
                statusChangedBy: null,
              }
            : {}),
        },
      });
      if (result.count === 0) return false;
      if (startsExecution) {
        await recordOrderStatusChange(tx, {
          organizationId,
          orderId: wasteRequestId,
          workflowVersionId: request.workflowVersionId,
          from: request.status,
          to: execution.to,
          reason: executionReason,
          changedByUserId: null,
          changedAt: now,
          action: execution.record.action,
          trigger: execution.record.trigger,
          requirementsSnapshot: execution.record.requirementsSnapshot,
        });
      }
      for (const item of progress.items) {
        await tx.orderLine.update({
          where: { id: item.itemId },
          data: { deliveredKg: item.deliveredKg },
        });
      }
      return true;
    });
    if (!updated) return;

    if (startsExecution) {
      await this.auditLogService.record({
        action: 'wasteRequest.executionStarted',
        entityType: 'WasteRequest',
        entityId: wasteRequestId,
        organizationId,
        actorUserId: null,
        requestId: null,
        ipAddress: null,
        userAgent: null,
        metadata: {
          body: {
            folio: request.folio,
            tripId: context.tripId ?? null,
            ticketNumber: context.ticketNumber ?? null,
            deliveredKg: progress.deliveredKg,
          },
        },
      });
    }

    for (const notice of decision.notify) {
      await this.sendNotice(
        organizationId,
        request,
        notice,
        progress,
        weighing,
      );
    }
  }

  private async startExecution(
    organizationId: string,
    request: {
      id: string;
      folio: string;
      status: string;
      workflowVersionId: string;
    },
  ): Promise<ResolvedOrderTransition | null> {
    try {
      return await this.transitions.resolve({
        organizationId,
        orderId: request.id,
        workflowVersionId: request.workflowVersionId,
        from: request.status,
        action: 'START_EXECUTION',
        actorUserId: null,
        endpointPermission: null,
        snapshot: null,
        facts: { 'viaje-finalizado': true },
      });
    } catch (error) {
      this.logger.warn(
        `La solicitud ${request.folio} no pasa a ejecución según su flujo: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  private async syncDeliveryWindows(
    organizationId: string,
    wasteRequestId: string,
    progress: ComputedProgress,
  ): Promise<number> {
    if (!this.deliveryWindows) return 0;
    const complete =
      progress.requestedKg !== null &&
      progress.requestedKg > 0 &&
      progress.deliveredKg >= progress.requestedKg;
    if (complete) {
      await this.deliveryWindows.closeActiveForRequest(
        organizationId,
        wasteRequestId,
        'COMPLETADA',
        DELIVERY_WINDOW_COMPLETED_REASON,
        null,
      );
      return 0;
    }
    const active = await this.deliveryWindows.findVigenteForRequest(
      organizationId,
      wasteRequestId,
    );
    return active.length;
  }

  async getProgress(
    organizationId: string,
    wasteRequestId: string,
  ): Promise<WasteRequestProgress> {
    const [{ progress }, request] = await Promise.all([
      this.snapshot(organizationId, wasteRequestId),
      this.prisma.order.findFirst({
        where: { id: wasteRequestId, organizationId },
        select: { progressUpdatedAt: true },
      }),
    ]);
    return {
      ...progress,
      updatedAt: request?.progressUpdatedAt?.toISOString() ?? null,
    };
  }

  async withProgress<T extends { id: string; organizationId: string }>(
    request: T,
  ): Promise<T & { progress: WasteRequestProgress }> {
    return {
      ...request,
      progress: await this.getProgress(request.organizationId, request.id),
    };
  }

  async withStoredProgress<T extends StoredProgressRequest>(
    requests: T[],
  ): Promise<(T & { progress: WasteRequestProgress })[]> {
    const organizationIds = [
      ...new Set(requests.map((request) => request.organizationId)),
    ];
    const tolerances = new Map(
      await Promise.all(
        organizationIds.map(
          async (id) => [id, await this.tolerancePercent(id)] as const,
        ),
      ),
    );
    return requests.map((request) => ({
      ...request,
      progress: {
        ...progressFromTotals({
          items: request.items.map((item) => ({
            itemId: item.id,
            wasteTypeId: item.wasteTypeId,
            wasteTypeName: item.wasteType?.name ?? null,
            requestedKg: item.requestedKg,
            deliveredKg: item.deliveredKg,
          })),
          deliveredKg: request.deliveredKg,
          tolerancePercent:
            tolerances.get(request.organizationId) ??
            WASTE_REQUEST_DEFAULT_CLOSE_TOLERANCE_PERCENT,
        }),
        updatedAt: request.progressUpdatedAt?.toISOString() ?? null,
      },
    }));
  }

  async tolerancePercent(organizationId: string): Promise<number> {
    const settings = await this.prisma.orderNotificationSettings.findUnique({
      where: { organizationId },
      select: { closeTolerancePercent: true },
    });
    return settings
      ? Number(settings.closeTolerancePercent)
      : WASTE_REQUEST_DEFAULT_CLOSE_TOLERANCE_PERCENT;
  }

  private async snapshot(
    organizationId: string,
    wasteRequestId: string,
  ): Promise<ProgressSnapshot> {
    const weighing = await isModuleEnabled(
      this.prisma,
      organizationId,
      'WEIGHING',
    );
    const [items, entries, activeServices, pendingServices, tolerance] =
      await Promise.all([
        this.prisma.orderLine.findMany({
          where: { wasteRequestId },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            wasteTypeId: true,
            requestedKg: true,
            wasteType: { select: { name: true } },
          },
        }),
        weighing
          ? this.weighedEntries(organizationId, wasteRequestId)
          : this.driverRecordedEntries(organizationId, wasteRequestId),
        this.prisma.tripStop.count({
          where: {
            externalRequestId: wasteRequestId,
            status: { not: 'CANCELADO' },
          },
        }),
        this.prisma.tripStop.count({
          where: weighing
            ? {
                externalRequestId: wasteRequestId,
                status: { not: 'CANCELADO' },
                disposalTripEntries: {
                  none: { trip: { status: 'FINALIZADO' } },
                },
              }
            : {
                externalRequestId: wasteRequestId,
                status: { notIn: ['CANCELADO', 'EJECUTADO'] },
              },
        }),
        this.tolerancePercent(organizationId),
      ]);

    const progress = computeProgress(
      items.map((item) => ({
        itemId: item.id,
        wasteTypeId: item.wasteTypeId,
        wasteTypeName: item.wasteType?.name ?? null,
        requestedKg:
          item.requestedKg === null ? null : Number(item.requestedKg),
      })),
      entries,
      tolerance,
    );
    return {
      progress: weighing ? progress : { ...progress, trips: [] },
      activeServices,
      pendingServices,
      weighing,
    };
  }

  private async weighedEntries(
    organizationId: string,
    wasteRequestId: string,
  ): Promise<ProgressEntryInput[]> {
    const entries = await this.prisma.weighingEntry.findMany({
      where: {
        organizationId,
        allocatedNetWeight: { not: null },
        trip: { status: 'FINALIZADO' },
        scheduledService: { externalRequestId: wasteRequestId },
      },
      select: {
        wasteTypeId: true,
        allocatedNetWeight: true,
        trip: {
          select: {
            id: true,
            ticketNumber: true,
            plate: true,
            serviceDate: true,
          },
        },
      },
    });
    return entries.map((entry) => ({
      wasteTypeId: entry.wasteTypeId,
      allocatedKg: Number(entry.allocatedNetWeight),
      tripId: entry.trip.id,
      ticketNumber: entry.trip.ticketNumber,
      plate: entry.trip.plate,
      serviceDate: entry.trip.serviceDate.toISOString().slice(0, 10),
    }));
  }

  private async driverRecordedEntries(
    organizationId: string,
    wasteRequestId: string,
  ): Promise<ProgressEntryInput[]> {
    const collections = await this.prisma.stopCollection.findMany({
      where: {
        organizationId,
        scheduledServiceResult: {
          scheduledService: {
            externalRequestId: wasteRequestId,
            status: 'EJECUTADO',
          },
        },
      },
      select: {
        wasteTypeId: true,
        quantity: true,
        measurementUnit: { select: { id: true, attributes: true } },
        scheduledServiceResult: {
          select: {
            scheduledService: {
              select: { id: true, serviceDate: true },
            },
          },
        },
      },
    });
    return collections.flatMap((collection) => {
      const factor = collection.measurementUnit
        ? unitFactor({
            id: collection.measurementUnit.id,
            attributes: collection.measurementUnit.attributes as Record<
              string,
              unknown
            > | null,
          })
        : null;
      const kg = requestedKgOf(Number(collection.quantity), factor);
      if (kg === null) return [];
      const service = collection.scheduledServiceResult.scheduledService;
      return [
        {
          wasteTypeId: collection.wasteTypeId,
          allocatedKg: kg,
          tripId: service.id,
          ticketNumber: null,
          plate: '',
          serviceDate: service.serviceDate.toISOString().slice(0, 10),
        },
      ];
    });
  }

  private async sendNotice(
    organizationId: string,
    request: { id: string; folio: string; requesterName: string },
    notice: WasteRequestProgressNotice,
    progress: ComputedProgress,
    weighing: boolean,
  ): Promise<void> {
    try {
      await this.notifications.notifyProgress(organizationId, {
        notice,
        folio: request.folio,
        clientName: request.requesterName,
        progress,
        measuredBy: weighing ? 'WEIGHING' : 'DRIVER',
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo enviar el aviso ${notice} de la solicitud ${request.folio}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
