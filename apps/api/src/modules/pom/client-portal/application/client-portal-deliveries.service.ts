import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CLIENT_OVERDUE_CARTERA_BLOCK_MESSAGE,
  normalizeDocumentNumber,
  type ClientDeliveryCarteraStatus,
  type ClientDeliveryReference,
  type ClientRecurringDelivery,
  type ClientRecurringDeliveryAction,
  type CreateClientDelivery,
  type CreateClientRecurringDelivery,
  type CreateDeliveryReplacement,
  type DeliveryProposal,
} from '@repo/shared';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { ClientRecurringDeliveriesService } from '../../../tms/fixed-routes/application/client-recurring-deliveries.service';
import { ClientDeliveriesService } from '../../../tms/scheduled-services/application/client-deliveries.service';
import {
  DeliveryEligibilityService,
  ELIGIBLE_REFERENCE_ORDERS,
} from '../../../yms/delivery-proposals/application/delivery-eligibility.service';
import { DeliveryProposalNotifier } from '../../../yms/delivery-proposals/application/delivery-proposal-notifier.service';
import { DeliveryProposalStore } from '../../../yms/delivery-proposals/application/delivery-proposal-store.service';
import { atVehiclePosition } from '../../../../common/http/vehicle-position-error';
import {
  CARTERA_CHECK_PORT,
  type CarteraCheckPort,
} from '../../waste-requests/domain/ports/cartera-check.port';
import { asOrderStatus } from '../../waste-requests/domain/entities/waste-request.entity';

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class ClientPortalDeliveriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly deliveries: ClientDeliveriesService,
    private readonly recurring: ClientRecurringDeliveriesService,
    private readonly eligibility: DeliveryEligibilityService,
    private readonly proposals: DeliveryProposalStore,
    private readonly notifier: DeliveryProposalNotifier,
    @Inject(CARTERA_CHECK_PORT)
    private readonly carteraCheck: CarteraCheckPort,
  ) {}

  async getCarteraStatus(
    userId: string,
    organizationId: string,
  ): Promise<ClientDeliveryCarteraStatus> {
    const clientId = await this.requireClientId(userId, organizationId);
    const blocked = await this.hasOverdueCartera(organizationId, clientId);
    return {
      blocked,
      message: blocked ? CLIENT_OVERDUE_CARTERA_BLOCK_MESSAGE : null,
    };
  }

  async listReferences(
    userId: string,
    organizationId: string,
  ): Promise<ClientDeliveryReference[]> {
    const clientId = await this.requireClientId(userId, organizationId);
    const today = bogotaTodayDate();
    const requests = await this.prisma.order.findMany({
      where: {
        organizationId,
        clientId,
        deletedAt: null,
        requiresTransport: false,
        ...ELIGIBLE_REFERENCE_ORDERS,
        contract: {
          is: {
            contractStartDate: { not: null },
            contractEndDate: { not: null, gte: today },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        folio: true,
        status: true,
        workflowState: {
          select: {
            code: true,
            name: true,
            clientName: true,
            category: true,
            color: true,
          },
        },
        contract: {
          select: { contractStartDate: true, contractEndDate: true },
        },
        items: {
          select: {
            wasteTypeId: true,
            measurementUnitId: true,
            wasteType: { select: { name: true } },
          },
        },
      },
    });
    const unitIds = [
      ...new Set(
        requests.flatMap((request) =>
          request.items.map((item) => item.measurementUnitId),
        ),
      ),
    ];
    const units =
      unitIds.length > 0
        ? await this.prisma.parameter.findMany({
            where: { id: { in: unitIds } },
            select: { id: true, name: true },
          })
        : [];
    const unitNames = new Map(units.map((unit) => [unit.id, unit.name]));
    return requests.map((request) => {
      const seen = new Set<string>();
      return {
        wasteRequestId: request.id,
        folio: request.folio,
        status: asOrderStatus(request.status),
        workflowState: request.workflowState,
        contractStartDate: request.contract?.contractStartDate
          ? isoDate(request.contract.contractStartDate)
          : null,
        contractEndDate: request.contract?.contractEndDate
          ? isoDate(request.contract.contractEndDate)
          : null,
        wastes: request.items.flatMap((item) => {
          if (seen.has(item.wasteTypeId)) return [];
          seen.add(item.wasteTypeId);
          return [
            {
              wasteTypeId: item.wasteTypeId,
              wasteTypeName: item.wasteType.name,
              measurementUnitId: item.measurementUnitId,
              measurementUnitName:
                unitNames.get(item.measurementUnitId) ?? null,
            },
          ];
        }),
      };
    });
  }

  async scheduleAdditional(
    userId: string,
    organizationId: string,
    dto: CreateClientDelivery,
  ): Promise<DeliveryProposal> {
    const clientId = await this.requireClientId(userId, organizationId);
    await this.assertNoOverdueCartera(organizationId, clientId);
    const dates = dto.vehicles.map((vehicle) => vehicle.date).sort();
    for (const date of dates) this.eligibility.assertNotPast(date);
    const reference = await this.eligibility.requireEligible(
      organizationId,
      clientId,
      dto.referenceWasteRequestId,
      dates[0],
      dates[dates.length - 1],
    );
    const total = dto.vehicles.length;
    for (const [index, vehicle] of dto.vehicles.entries()) {
      await atVehiclePosition(index, total, async () => {
        await this.eligibility.assertWastes(
          organizationId,
          reference,
          vehicle.wastes,
        );
        await this.deliveries.assertFleetOwnership(
          organizationId,
          clientId,
          vehicle.vehicleId,
          vehicle.driverId,
        );
      });
    }
    return this.proposals.create({
      organizationId,
      clientId,
      wasteRequestId: reference.id,
      kind: 'ENTREGA_ADICIONAL',
      proposedByUserId: userId,
      trips: dto.vehicles.map((vehicle) => ({
        vehicleId: vehicle.vehicleId,
        driverId: vehicle.driverId,
        date: vehicle.date,
        time: vehicle.time,
        wastes: vehicle.wastes,
      })),
    });
  }

  async listRecurring(
    userId: string,
    organizationId: string,
  ): Promise<ClientRecurringDelivery[]> {
    const clientId = await this.requireClientId(userId, organizationId);
    const rows = await this.recurring.list(organizationId, clientId);
    return this.attachFolios(rows);
  }

  async createRecurring(
    userId: string,
    organizationId: string,
    dto: CreateClientRecurringDelivery,
  ): Promise<DeliveryProposal> {
    const clientId = await this.requireClientId(userId, organizationId);
    await this.assertNoOverdueCartera(organizationId, clientId);
    this.eligibility.assertNotPast(dto.startDate);
    const reference = await this.eligibility.requireEligible(
      organizationId,
      clientId,
      dto.referenceWasteRequestId,
      dto.startDate,
      dto.endDate,
    );
    await this.eligibility.assertWastes(organizationId, reference, dto.wastes);
    await this.deliveries.assertFleetOwnership(
      organizationId,
      clientId,
      dto.vehicleId,
      dto.driverId,
    );
    return this.proposals.create({
      organizationId,
      clientId,
      wasteRequestId: reference.id,
      kind: 'ENTREGA_RECURRENTE',
      proposedByUserId: userId,
      recurringWeekdays: dto.weekdays,
      recurringFrom: dto.startDate,
      recurringTo: dto.endDate,
      trips: [
        {
          vehicleId: dto.vehicleId,
          driverId: dto.driverId,
          date: null,
          time: dto.time,
          wastes: dto.wastes,
        },
      ],
    });
  }

  async applyRecurringAction(
    userId: string,
    organizationId: string,
    routeId: string,
    dto: ClientRecurringDeliveryAction,
  ): Promise<ClientRecurringDelivery> {
    const clientId = await this.requireClientId(userId, organizationId);
    const row = await this.recurring.applyAction(
      organizationId,
      clientId,
      routeId,
      dto.action,
    );
    const [withFolio] = await this.attachFolios([row]);
    await this.notifier.notifyRecurringAction(
      organizationId,
      clientId,
      withFolio,
      dto.action,
    );
    return withFolio;
  }

  async listProposals(
    userId: string,
    organizationId: string,
  ): Promise<DeliveryProposal[]> {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.proposals.listForClient(organizationId, clientId);
  }

  async cancelProposal(
    userId: string,
    organizationId: string,
    proposalId: string,
    reason: string | null,
  ): Promise<DeliveryProposal> {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.proposals.cancelByClient(
      organizationId,
      clientId,
      proposalId,
      reason,
    );
  }

  async createReplacement(
    userId: string,
    organizationId: string,
    dto: CreateDeliveryReplacement,
  ): Promise<DeliveryProposal> {
    const clientId = await this.requireClientId(userId, organizationId);
    await this.deliveries.assertFleetOwnership(
      organizationId,
      clientId,
      dto.vehicleId,
      dto.driverId,
    );

    if (dto.replacesScheduledServiceId) {
      const date = dto.date as string;
      const service = await this.deliveries.findClientDeliveryService(
        organizationId,
        clientId,
        dto.replacesScheduledServiceId,
      );
      if (!service) throw new NotFoundException('Servicio no encontrado.');
      if (!service.changeable) {
        throw new BadRequestException('El servicio ya no se puede cambiar.');
      }
      this.eligibility.assertNotPast(date);
      const isRequestDelivery = !!service.externalRequestId;
      const wasteRequestId =
        service.externalRequestId ?? service.referenceWasteRequestId;
      if (!wasteRequestId) {
        throw new BadRequestException(
          'El servicio no está ligado a una solicitud.',
        );
      }
      if (isRequestDelivery) {
        const request = await this.prisma.order.findFirst({
          where: { id: wasteRequestId, organizationId, clientId },
          select: {
            contract: {
              select: { contractStartDate: true, contractEndDate: true },
            },
          },
        });
        const startIso = request?.contract?.contractStartDate
          ? isoDate(request.contract.contractStartDate)
          : null;
        const endIso = request?.contract?.contractEndDate
          ? isoDate(request.contract.contractEndDate)
          : null;
        if ((startIso && date < startIso) || (endIso && date > endIso)) {
          throw new BadRequestException(
            'La fecha de entrega debe estar dentro de la vigencia del contrato.',
          );
        }
      } else {
        await this.eligibility.requireEligible(
          organizationId,
          clientId,
          wasteRequestId,
          date,
          date,
        );
      }
      return this.proposals.create({
        organizationId,
        clientId,
        wasteRequestId,
        kind: isRequestDelivery ? 'ENTREGA_SOLICITUD' : 'ENTREGA_ADICIONAL',
        proposedByUserId: userId,
        observations: dto.observations ?? null,
        replacesScheduledServiceId: service.id,
        trips: [
          {
            vehicleId: dto.vehicleId,
            driverId: dto.driverId,
            date,
            time: dto.time,
            wastes: service.wastes,
          },
        ],
      });
    }

    const routeId = dto.replacesFixedRouteId as string;
    const route = await this.recurring.findRoute(
      organizationId,
      clientId,
      routeId,
    );
    if (!route)
      throw new NotFoundException('Entrega recurrente no encontrada.');
    if (route.status === 'TERMINADA' || !route.referenceWasteRequestId) {
      throw new BadRequestException('El servicio ya no se puede cambiar.');
    }
    const startDate = dto.startDate as string;
    const endDate = dto.endDate as string;
    this.eligibility.assertNotPast(startDate);
    await this.eligibility.requireEligible(
      organizationId,
      clientId,
      route.referenceWasteRequestId,
      startDate,
      endDate,
    );
    const wastes = await this.recurring.findRouteWastes(
      organizationId,
      route.id,
    );
    return this.proposals.create({
      organizationId,
      clientId,
      wasteRequestId: route.referenceWasteRequestId,
      kind: 'ENTREGA_RECURRENTE',
      proposedByUserId: userId,
      observations: dto.observations ?? null,
      replacesFixedRouteId: route.id,
      recurringWeekdays: dto.weekdays ?? [],
      recurringFrom: startDate,
      recurringTo: endDate,
      trips: [
        {
          vehicleId: dto.vehicleId,
          driverId: dto.driverId,
          date: null,
          time: dto.time,
          wastes,
        },
      ],
    });
  }

  private async attachFolios(
    rows: ClientRecurringDelivery[],
  ): Promise<ClientRecurringDelivery[]> {
    const ids = [
      ...new Set(
        rows
          .map((row) => row.referenceWasteRequestId)
          .filter((id): id is string => !!id),
      ),
    ];
    if (ids.length === 0) return rows;
    const requests = await this.prisma.order.findMany({
      where: { id: { in: ids } },
      select: { id: true, folio: true },
    });
    const folios = new Map(
      requests.map((request) => [request.id, request.folio]),
    );
    return rows.map((row) => ({
      ...row,
      referenceFolio: row.referenceWasteRequestId
        ? (folios.get(row.referenceWasteRequestId) ?? null)
        : null,
    }));
  }

  private async assertNoOverdueCartera(
    organizationId: string,
    clientId: string,
  ): Promise<void> {
    if (await this.hasOverdueCartera(organizationId, clientId)) {
      throw new ForbiddenException(CLIENT_OVERDUE_CARTERA_BLOCK_MESSAGE);
    }
  }

  private async hasOverdueCartera(
    organizationId: string,
    clientId: string,
  ): Promise<boolean> {
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, organizationId },
      select: {
        siesaVerified: true,
        document: true,
        documentNumber: true,
        allowOverdueCarteraActions: true,
      },
    });
    if (!client?.siesaVerified || client.allowOverdueCarteraActions) {
      return false;
    }
    const result = await this.carteraCheck.check(
      organizationId,
      client.documentNumber ?? normalizeDocumentNumber(client.document),
    );
    return result.hasOverdue;
  }

  private requireClientId(userId: string, organizationId: string) {
    return this.eligibility.requireClientId(userId, organizationId);
  }
}
