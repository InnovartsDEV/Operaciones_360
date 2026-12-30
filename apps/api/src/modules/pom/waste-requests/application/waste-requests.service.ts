import { vehicleLabel } from '@repo/shared';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { WasteRequestStatus } from '@repo/shared';
import { validateTariffGeneration } from '../domain/tariff-generation';
import { ClientTariffGenerationService } from './client-tariff-generation.service';
import {
  CLIENT_PORTAL_PROVISIONING_PORT,
  type ClientPortalProvisioningPort,
} from '../domain/ports/client-portal-provisioning.port';
import { isTariffExpired } from '../../../tms/tariffs/domain/tariff-validity';
import { vehicleCapacityKg } from '@repo/shared';
import { isModuleEnabled } from '../../../../lib/organization-modules';
import { AxleConfigurationsService } from '../../../tms/axle-configurations/application/axle-configurations.service';
import { atVehiclePosition } from '../../../../common/http/vehicle-position-error';
import type { WasteRequest } from '../domain/entities/waste-request.entity';
import {
  documentNumberError,
  isRutRequired,
  normalizeDocumentNumber,
  RUT_DOCUMENT_CODE,
  RUT_REQUIRED_MESSAGE,
  type ApplyOrderTransition,
  findState,
  type WorkflowStateCategory,
  type OrderWorkflowStages,
  type OrderWorkflowView,
  isOrderClosedCategory,
  isOrderInProgress,
  clientContactEmail,
  MeasurementUnitConversionError,
  convertQuantity,
  sumInUnit,
  resolveGrantedPermissions,
  type AssignWasteRequestMember,
  type CarteraDecision,
  type ClientDeliveryConfirmation,
  type ClientDeliveryWindowPlan,
  type ClientDeliveryWindowVehicle,
  type AddWasteRequestVehicle,
  type AssignmentNotificationSummary,
  type ScheduleVehicle,
  type UpdateWasteRequestVehicle,
  type DeliveryProposal,
  type ProposeRequestDeliveryWindow,
  type RequestDeliveryWindowChange,
  type UpdateDeliveryWindow,
  type ClientRespondWasteRequest,
  type QuoteContract,
  type RescheduleClientDelivery,
  type WasteRequestDeliveryInput,
  normalizePlate,
  usesUnifiedContract,
  DELIVERY_PROPOSAL_AWAITING_SIESA_MESSAGE,
  DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE,
  DELIVERY_WINDOW_END_DATE_MESSAGE,
  DELIVERY_WINDOW_END_TIME_MESSAGE,
  DELIVERY_WINDOW_NOT_CHANGEABLE_MESSAGE,
  deliveryWindowReplacedReason,
  WASTE_REQUEST_MAX_VEHICLES,
  scheduledServiceTimeConflictMessage,
  WASTE_REQUEST_CATALOG_CODES,
  type CreateWasteRequest,
  type GenerateQuote,
  type ScheduleWasteRequest,
  type UpdateWasteRequest,
  type UpdateWasteRequestStatus,
  type VehicleAvailability,
  type VehicleAvailabilitySummary,
  type WasteRequestPrecheckResult,
  type WasteRequestReportsSummary,
  type WasteTypeCatalog,
  unitFactor,
  quoteVatValue,
  type QuotePreviewDocument,
} from '@repo/shared';
import { buildQuoteBreakdown } from '../domain/quote-breakdown';
import {
  requestedKgOf,
  totalRequestedKg,
} from '../domain/waste-request-progress';
import { WasteRequestProgressService } from './waste-request-progress.service';
import {
  CARTERA_CHECK_PORT,
  type CarteraCheckPort,
  type CarteraCheckResult,
} from '../domain/ports/cartera-check.port';
import {
  WASTE_REQUEST_REPOSITORY,
  type ClientPortalOwnership,
  type WasteRequestCarteraUpdate,
  type WasteRequestClientStatus,
  type NegotiatedClientTariffs,
  type WasteRequestItemToCreate,
  type WasteRequestQuotePricing,
  type WasteRequestItemTariffAssignment,
  type WasteRequestTransportTariffAssignment,
  type WasteRequestRepositoryPort,
} from '../domain/ports/waste-request.repository.port';
import {
  WASTE_REQUEST_DOCUMENT_REPOSITORY,
  type WasteRequestDocumentRepositoryPort,
} from '../domain/ports/waste-request-document.repository.port';
import { toCsv } from '../../../../common/csv/to-csv';
import { getEffectiveRoles } from '../../../../lib/role-permissions';
import { writeOrderClientDelivery } from '../../../../lib/order-client-delivery';
import {
  WasteRequestCatalogsService,
  type WasteRequestCatalogs,
} from './waste-request-catalogs.service';
import { WasteRequestDraftsService } from './waste-request-drafts.service';
import { WasteRequestNotificationsService } from './waste-request-notifications.service';
import {
  QuoteDocumentGenerationService,
  type QuoteDocumentGenerationInput,
} from './quote-document-generation.service';
import { TarifasResiduoService } from '../../../tms/tariffs/application/tarifas-residuo.service';
import { TarifasVehiculoService } from '../../../tms/tariffs/application/tarifas-vehiculo.service';
import {
  ORDER_LINE_RULES,
  type OrderLineRulesPort,
} from '../domain/ports/order-line-rules.port';
import { NEUTRAL_ORDER_LINE_RULES } from '../domain/neutral-order-line-rules';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../../tms/clients/domain/ports/client.repository.port';
import type { Client } from '../../../tms/clients/domain/entities/client.entity';
import { organizationName } from '../../../../common/organization/organization-name';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { VehicleAvailabilityService } from '../../../tms/availability/application/vehicle-availability.service';
import { ScheduledServicesService } from '../../../tms/scheduled-services/application/scheduled-services.service';
import {
  EXCLUSIVE_DEMAND_PORT,
  type ExclusiveDemandPort,
} from '../../../tms/domain/ports/exclusive-demand.port';
import { ClientDeliveriesService } from '../../../tms/scheduled-services/application/client-deliveries.service';
import {
  DeliveryWindowsService,
  type DeliveryWindowRow,
} from '../../../tms/scheduled-services/application/delivery-windows.service';
import { AuditLogService } from '../../../core/audit/application/audit-log.service';
import { DeliveryProposalStore } from '../../../yms/delivery-proposals/application/delivery-proposal-store.service';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import { findBusyService } from '../domain/order-services';
import {
  OrderTransitions,
  type OrderTransitionInput,
  type ResolvedOrderTransition,
} from '../../order-workflow/application/order-transitions.service';
import { normalizeIdempotencyKey } from '../../order-workflow/infrastructure/order-status-history';
import { isDedicatedOrderAction } from '../../order-workflow/domain/order-transition';
import { isSiesaEnabledFor } from '../../../integrations/siesa/application/siesa-sync-health.service';

const MAX_LIMIT = 500;
const DEFAULT_LIMIT = 20;
const EXPORT_LIMIT = 5000;

const CSV_HEADER = [
  'Folio',
  'Estado',
  'Canal',
  'Tipo de documento',
  'Número de identificación',
  'RUT',
  'Nombre',
  'Correo',
  'Teléfono',
  'Tipo de residuo',
  'Cantidad aproximada',
  'Unidad de medida',
  'Requiere transporte',
  'Dirección de recolección',
  'Departamento de recolección',
  'Ciudad de recolección',
  'Frecuencia de recolección',
  'Inicio de recolección',
  'Días de recolección',
  'Valor tarifa',
  'Fecha de solicitud',
];

const roundMoney = (value: number): number => Math.round(value * 100) / 100;

const NEW_CLIENT_ENTRY_REASON =
  'Cliente nuevo: pendiente de verificación del comercial.';

const EXISTING_CLIENT_ENTRY_REASON =
  'Cliente existente al día en Siesa: pendiente de programación.';

function contractRangeLabel(
  start: string | undefined,
  end: string | undefined,
): string {
  const format = (iso: string) => iso.split('-').reverse().join('/');
  if (start && end) return `${format(start)} – ${format(end)}`;
  if (start) return `desde ${format(start)}`;
  return `hasta ${format(end ?? '')}`;
}

type KeptPrice = { value: number; listValue: number };

function keptItemPrices(wasteRequest: WasteRequest): Map<string, KeptPrice> {
  const kept = new Map<string, KeptPrice>();
  for (const item of wasteRequest.items) {
    if (
      item.tarifaResiduoId &&
      item.tariffValue !== null &&
      item.listTariffValue !== null
    ) {
      kept.set(item.tarifaResiduoId, {
        value: item.tariffValue,
        listValue: item.listTariffValue,
      });
    }
  }
  return kept;
}

function keptVehiclePrice(
  wasteRequest: WasteRequest,
): (KeptPrice & { id: string }) | null {
  if (
    !wasteRequest.tarifaVehiculoId ||
    wasteRequest.vehicleTariffValue === null ||
    wasteRequest.listVehicleTariffValue === null
  ) {
    return null;
  }
  return {
    id: wasteRequest.tarifaVehiculoId,
    value: wasteRequest.vehicleTariffValue,
    listValue: wasteRequest.listVehicleTariffValue,
  };
}

@Injectable()
export class WasteRequestsService {
  private readonly logger = new Logger(WasteRequestsService.name);

  constructor(
    @Inject(WASTE_REQUEST_REPOSITORY)
    private readonly wasteRequestRepository: WasteRequestRepositoryPort,
    @Inject(WASTE_REQUEST_DOCUMENT_REPOSITORY)
    private readonly documentRepository: WasteRequestDocumentRepositoryPort,
    @Inject(CARTERA_CHECK_PORT)
    private readonly carteraCheckPort: CarteraCheckPort,
    private readonly catalogsService: WasteRequestCatalogsService,
    private readonly draftsService: WasteRequestDraftsService,
    private readonly notificationsService: WasteRequestNotificationsService,
    private readonly tarifasResiduoService: TarifasResiduoService,
    private readonly tarifasVehiculoService: TarifasVehiculoService,
    @Optional()
    @Inject(ORDER_LINE_RULES)
    private readonly orderLineRules: OrderLineRulesPort | undefined,
    private readonly prisma: PrismaService,
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
    private readonly vehicleAvailabilityService: VehicleAvailabilityService,
    private readonly scheduledServicesService: ScheduledServicesService,
    @Inject(EXCLUSIVE_DEMAND_PORT)
    private readonly exclusiveDemand: ExclusiveDemandPort,
    private readonly auditLogService: AuditLogService,
    private readonly quoteDocumentGeneration: QuoteDocumentGenerationService,
    private readonly axleConfigurationsService: AxleConfigurationsService,
    private readonly clientDeliveries: ClientDeliveriesService,
    private readonly deliveryProposals: DeliveryProposalStore,
    private readonly progressService: WasteRequestProgressService,
    private readonly clientTariffGeneration: ClientTariffGenerationService,
    private readonly transitions: OrderTransitions,
    @Optional()
    private readonly deliveryWindows?: DeliveryWindowsService,
    @Optional()
    @Inject(CLIENT_PORTAL_PROVISIONING_PORT)
    private readonly clientPortalProvisioning?: ClientPortalProvisioningPort,
  ) {}

  private nextStatus(
    order: WasteRequest,
    input: Omit<
      OrderTransitionInput,
      'organizationId' | 'orderId' | 'workflowVersionId' | 'from' | 'snapshot'
    >,
  ): Promise<ResolvedOrderTransition> {
    return this.transitions.resolve({
      ...input,
      organizationId: order.organizationId,
      orderId: order.id,
      workflowVersionId: order.workflowVersionId,
      from: order.status,
      snapshot: order,
    });
  }

  private get lineRules(): OrderLineRulesPort {
    return this.orderLineRules ?? NEUTRAL_ORDER_LINE_RULES;
  }

  private todayIso(): string {
    return bogotaTodayDate().toISOString().slice(0, 10);
  }

  private async resolveDelivery(
    organizationId: string,
    clientId: string,
    requiresTransport: boolean,
    delivery: WasteRequestDeliveryInput | null | undefined,
  ): Promise<WasteRequestDeliveryInput | null | undefined> {
    if (requiresTransport) return null;
    if (!delivery) return undefined;
    for (const vehicleId of delivery.vehicleIds) {
      await this.clientDeliveries.assertFleetOwnership(
        organizationId,
        clientId,
        vehicleId,
        null,
      );
    }
    return delivery;
  }

  private async withDeliveryDetails<T extends WasteRequest>(
    wasteRequest: T,
    includeAllProposals = false,
  ): Promise<T> {
    if (wasteRequest.requiresTransport) {
      return wasteRequest;
    }
    const [
      deliveryProposal,
      deliveryProposals,
      deliveryWindows,
      canAddDeliveryVehicle,
    ] = await Promise.all([
      this.deliveryProposals.currentRequestProposal(
        wasteRequest.organizationId,
        wasteRequest.id,
      ),
      includeAllProposals
        ? this.deliveryProposals.listForRequest(
            wasteRequest.organizationId,
            wasteRequest.id,
          )
        : Promise.resolve(undefined),
      this.deliveryWindows
        ? this.deliveryWindows.listForRequest(
            wasteRequest.organizationId,
            wasteRequest.id,
          )
        : Promise.resolve([]),
      this.deliveryWindows
        ? this.canAddDeliveryVehicle(wasteRequest)
        : Promise.resolve(false),
    ]);
    const withProposals = {
      ...wasteRequest,
      deliveryProposal,
      ...(deliveryProposals ? { deliveryProposals } : {}),
      deliveryWindows,
      canAddDeliveryVehicle,
    };
    if (
      (wasteRequest.deliveryVehicleIds?.length ?? 0) === 0 &&
      !wasteRequest.deliveryPrincipalVehicleId
    ) {
      return withProposals;
    }
    const ids = [...(wasteRequest.deliveryVehicleIds ?? [])];
    if (
      wasteRequest.deliveryPrincipalVehicleId &&
      !ids.includes(wasteRequest.deliveryPrincipalVehicleId)
    ) {
      ids.push(wasteRequest.deliveryPrincipalVehicleId);
    }
    const vehicles = await this.prisma.vehicle.findMany({
      where: {
        id: { in: ids },
        organizationId: wasteRequest.organizationId,
      },
      include: { vehicleType: { select: { name: true } } },
    });
    const byId = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
    const deliveryVehicles = ids
      .map((id) => byId.get(id))
      .filter((vehicle): vehicle is NonNullable<typeof vehicle> => !!vehicle)
      .map((vehicle) => ({
        id: vehicle.id,
        plate: vehicle.plate,
        name: vehicle.name,
        vehicleTypeName: vehicle.vehicleType?.name ?? null,
        isPrincipal: vehicle.id === wasteRequest.deliveryPrincipalVehicleId,
        isActive: vehicle.isActive && vehicle.deletedAt === null,
      }));
    return { ...withProposals, deliveryVehicles };
  }

  private async assertDeliveryConfirmation(
    wasteRequest: WasteRequest,
    delivery: ClientDeliveryConfirmation,
    restrictToChosenVehicles: boolean,
  ): Promise<void> {
    if (
      restrictToChosenVehicles &&
      wasteRequest.deliveryVehicleIds.length > 0 &&
      !wasteRequest.deliveryVehicleIds.includes(delivery.vehicleId)
    ) {
      throw new BadRequestException(
        'El vehículo debe ser uno de los elegidos en la solicitud.',
      );
    }
    await this.clientDeliveries.assertFleetOwnership(
      wasteRequest.organizationId,
      wasteRequest.clientId,
      delivery.vehicleId,
      delivery.driverId,
    );
    if (delivery.date < this.todayIso()) {
      throw new BadRequestException(
        'La fecha de entrega no puede ser anterior a hoy.',
      );
    }
    this.assertWithinContract(
      wasteRequest,
      delivery.date,
      'La fecha de entrega',
    );
  }

  offersAction(wasteRequest: WasteRequest, action: string): Promise<boolean> {
    return this.transitions.offers(wasteRequest, action);
  }

  private awaitsErpClient(wasteRequest: WasteRequest): Promise<boolean> {
    return this.transitions.offers(wasteRequest, 'ERP_CLIENT_CREATED');
  }

  private async canProposeRequestDelivery(
    wasteRequest: WasteRequest,
  ): Promise<boolean> {
    if (wasteRequest.requiresTransport) {
      return false;
    }
    if (isOrderInProgress(wasteRequest)) {
      return wasteRequest.pendienteDeProgramacion;
    }
    return this.awaitsErpClient(wasteRequest);
  }

  private async createRequestDeliveryProposal(
    wasteRequest: WasteRequest,
    windows: ClientDeliveryWindowVehicle[],
    observations: string | null,
    actorUserId: string,
  ): Promise<DeliveryProposal> {
    return this.deliveryProposals.create({
      organizationId: wasteRequest.organizationId,
      clientId: wasteRequest.clientId,
      wasteRequestId: wasteRequest.id,
      kind: 'ENTREGA_SOLICITUD',
      proposedByUserId: actorUserId,
      observations,
      trips: windows.map((window) => this.toProposalTrip(window)),
    });
  }

  private async tryCreateRequestDeliveryProposal(
    wasteRequest: WasteRequest,
    delivery: ClientDeliveryWindowPlan,
    actorUserId: string | null,
  ): Promise<void> {
    try {
      await this.createRequestDeliveryProposal(
        wasteRequest,
        delivery.vehicles,
        null,
        actorUserId ?? 'system',
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `No se pudo registrar la programación de entrega de ${wasteRequest.folio}: ${message}`,
      );
    }
  }

  async proposeRequestDelivery(
    id: string,
    accounts: ClientPortalOwnership[],
    dto: ProposeRequestDeliveryWindow,
    actorUserId: string,
  ): Promise<DeliveryProposal> {
    const wasteRequest = await this.findOneForClientPortal(id, accounts);
    if (
      !(await this.canProposeRequestDelivery(wasteRequest)) &&
      !(await this.canAddDeliveryVehicle(wasteRequest))
    ) {
      throw new ConflictException(
        'Esta solicitud no tiene una entrega pendiente por programar.',
      );
    }
    await this.assertDeliveryWindows(wasteRequest, dto.vehicles, 'propose');
    return this.createRequestDeliveryProposal(
      wasteRequest,
      dto.vehicles,
      dto.observations ?? null,
      actorUserId,
    );
  }

  async approveRequestDelivery(
    id: string,
    organizationId: string,
    windows: ClientDeliveryWindowVehicle[],
  ): Promise<{ deliveryWindowIds: string[] }> {
    const wasteRequest = await this.findOne(id, organizationId);
    if (await this.awaitsErpClient(wasteRequest)) {
      throw new ConflictException(DELIVERY_PROPOSAL_AWAITING_SIESA_MESSAGE);
    }
    const addingVehicle =
      !wasteRequest.pendienteDeProgramacion &&
      (await this.canAddDeliveryVehicle(wasteRequest));
    if (
      wasteRequest.requiresTransport ||
      !isOrderInProgress(wasteRequest) ||
      (!wasteRequest.pendienteDeProgramacion && !addingVehicle)
    ) {
      throw new ConflictException(
        'La solicitud debe estar programada y pendiente de programación para aprobar su entrega.',
      );
    }
    await this.assertDeliveryWindows(wasteRequest, windows, 'approve');
    const created = await this.windows.create({
      organizationId,
      clientId: wasteRequest.clientId,
      externalRequestId: wasteRequest.id,
      label: wasteRequest.folio,
      windows: windows.map((window) => this.toWindowInput(window)),
    });
    await this.refreshDeliveryFromWindows(wasteRequest);
    return { deliveryWindowIds: created.map((window) => window.id) };
  }

  async approveRequestWindowChange(
    id: string,
    organizationId: string,
    input: {
      replacesWindowId: string;
      proposalFolio: string;
      window: Omit<ClientDeliveryWindowVehicle, 'wastes'>;
    },
    actorUserId: string | null,
  ): Promise<{ deliveryWindowIds: string[] }> {
    const wasteRequest = await this.findOne(id, organizationId);
    if (!isOrderInProgress(wasteRequest)) {
      throw new ConflictException(DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE);
    }
    const current = await this.windows.findWindow(
      organizationId,
      input.replacesWindowId,
    );
    if (
      !current ||
      current.externalRequestId !== wasteRequest.id ||
      current.status !== 'ACTIVA'
    ) {
      throw new ConflictException(DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE);
    }
    const window: ClientDeliveryWindowVehicle = {
      ...input.window,
      wastes: this.windowWastesOf(current),
    };
    await this.assertDeliveryWindows(wasteRequest, [window], 'approve', [
      current.id,
    ]);
    const created = await this.windows.create({
      organizationId,
      clientId: wasteRequest.clientId,
      externalRequestId: wasteRequest.id,
      label: wasteRequest.folio,
      windows: [this.toWindowInput(window)],
      replaces: {
        windowId: current.id,
        reason: deliveryWindowReplacedReason(input.proposalFolio),
        userId: actorUserId,
      },
    });
    await this.refreshDeliveryFromWindows(wasteRequest);
    return { deliveryWindowIds: created.map((row) => row.id) };
  }

  async requestDeliveryWindowChange(
    id: string,
    accounts: ClientPortalOwnership[],
    dto: RequestDeliveryWindowChange,
    actorUserId: string,
  ): Promise<DeliveryProposal> {
    const wasteRequest = await this.findOneForClientPortal(id, accounts);
    const current = await this.windows.findWindow(
      wasteRequest.organizationId,
      dto.replacesDeliveryWindowId,
    );
    if (
      !current ||
      current.externalRequestId !== wasteRequest.id ||
      current.status !== 'ACTIVA' ||
      !isOrderInProgress(wasteRequest)
    ) {
      throw new ConflictException(DELIVERY_WINDOW_NOT_CHANGEABLE_MESSAGE);
    }
    const window: ClientDeliveryWindowVehicle = {
      vehicleId: dto.vehicleId,
      driverId: dto.driverId,
      startDate: dto.startDate,
      endDate: dto.endDate,
      startTime: dto.startTime,
      endTime: dto.endTime,
      wastes: this.windowWastesOf(current),
    };
    await this.assertDeliveryWindows(wasteRequest, [window], 'propose', [
      current.id,
    ]);
    return this.deliveryProposals.create({
      organizationId: wasteRequest.organizationId,
      clientId: wasteRequest.clientId,
      wasteRequestId: wasteRequest.id,
      kind: 'ENTREGA_SOLICITUD',
      proposedByUserId: actorUserId,
      observations: dto.observations ?? null,
      replacesDeliveryWindowId: current.id,
      trips: [this.toProposalTrip(window)],
    });
  }

  async updateDeliveryWindow(
    id: string,
    organizationId: string,
    windowId: string,
    dto: UpdateDeliveryWindow,
    actorUserId: string,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    const current = await this.requireRequestWindow(wasteRequest, windowId);
    if (current.status !== 'ACTIVA') {
      throw new ConflictException(DELIVERY_WINDOW_NOT_CHANGEABLE_MESSAGE);
    }
    const window: ClientDeliveryWindowVehicle = {
      ...dto,
      wastes: this.windowWastesOf(current),
    };
    await this.assertDeliveryWindows(wasteRequest, [window], 'approve', [
      current.id,
    ]);
    const updated = await this.windows.update(organizationId, current.id, dto);
    await this.refreshDeliveryFromWindows(wasteRequest);
    await this.recordDeliveryWindowAudit(
      'deliveryWindow.updated',
      wasteRequest,
      current.id,
      actorUserId,
      {
        before: {
          vehicleId: current.vehicleId,
          driverId: current.driverId,
          startDate: current.startDate.toISOString().slice(0, 10),
          endDate: current.endDate.toISOString().slice(0, 10),
          startTime: current.startTime,
          endTime: current.endTime,
        },
        after: {
          vehicleId: updated.vehicleId,
          driverId: updated.driverId,
          startDate: dto.startDate,
          endDate: dto.endDate,
          startTime: dto.startTime,
          endTime: dto.endTime,
        },
      },
    );
    return this.findOne(id, organizationId);
  }

  async cancelDeliveryWindow(
    id: string,
    organizationId: string,
    windowId: string,
    reason: string,
    actorUserId: string,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    const current = await this.requireRequestWindow(wasteRequest, windowId);
    await this.windows.cancel(
      organizationId,
      current.id,
      reason.trim(),
      actorUserId,
    );
    await this.recordDeliveryWindowAudit(
      'deliveryWindow.cancelled',
      wasteRequest,
      current.id,
      actorUserId,
      { reason: reason.trim() },
    );
    await this.progressService.recompute(organizationId, wasteRequest.id);
    return this.findOne(id, organizationId);
  }

  private async requireRequestWindow(
    wasteRequest: WasteRequest,
    windowId: string,
  ): Promise<DeliveryWindowRow> {
    const window = await this.windows.findWindow(
      wasteRequest.organizationId,
      windowId,
    );
    if (!window || window.externalRequestId !== wasteRequest.id) {
      throw new NotFoundException('Franja de ingreso no encontrada.');
    }
    return window;
  }

  private async recordDeliveryWindowAudit(
    action: 'deliveryWindow.updated' | 'deliveryWindow.cancelled',
    wasteRequest: WasteRequest,
    windowId: string,
    actorUserId: string,
    body: Record<string, unknown>,
  ): Promise<void> {
    await this.auditLogService
      .record({
        action,
        entityType: 'ClientDeliveryWindow',
        entityId: windowId,
        organizationId: wasteRequest.organizationId,
        actorUserId,
        requestId: null,
        ipAddress: null,
        userAgent: null,
        metadata: {
          body: {
            wasteRequestId: wasteRequest.id,
            folio: wasteRequest.folio,
            ...body,
          },
        },
      })
      .catch(() => undefined);
  }

  private get windows(): DeliveryWindowsService {
    if (!this.deliveryWindows) {
      throw new Error('El servicio de franjas de ingreso no está disponible.');
    }
    return this.deliveryWindows;
  }

  private async canAddDeliveryVehicle(
    wasteRequest: WasteRequest,
  ): Promise<boolean> {
    if (wasteRequest.requiresTransport || !isOrderInProgress(wasteRequest)) {
      return false;
    }
    if (
      wasteRequest.requestedKg !== null &&
      wasteRequest.deliveredKg >= wasteRequest.requestedKg
    ) {
      return false;
    }
    const active = await this.windows.findVigenteForRequest(
      wasteRequest.organizationId,
      wasteRequest.id,
    );
    return active.length > 0;
  }

  private async assertDeliveryWindows(
    wasteRequest: WasteRequest,
    windows: ClientDeliveryWindowVehicle[],
    mode: 'propose' | 'approve',
    excludeWindowIds: string[] = [],
  ): Promise<void> {
    const requestWasteTypes = new Set(
      wasteRequest.items.map((item) => item.wasteTypeId),
    );
    const today = this.todayIso();
    for (const [index, window] of windows.entries()) {
      await atVehiclePosition(index, windows.length, async () => {
        if (
          wasteRequest.deliveryVehicleIds.length > 0 &&
          !wasteRequest.deliveryVehicleIds.includes(window.vehicleId)
        ) {
          throw new BadRequestException(
            'El vehículo debe ser uno de los elegidos en la solicitud.',
          );
        }
        await this.windows.assertFleet(
          wasteRequest.organizationId,
          wasteRequest.clientId,
          window.vehicleId,
          window.driverId,
        );
        if (window.endDate < window.startDate) {
          throw new BadRequestException(DELIVERY_WINDOW_END_DATE_MESSAGE);
        }
        if (window.endTime <= window.startTime) {
          throw new BadRequestException(DELIVERY_WINDOW_END_TIME_MESSAGE);
        }
        if (mode === 'propose' && window.startDate < today) {
          throw new BadRequestException(
            'La fecha desde no puede ser anterior a hoy.',
          );
        }
        if (window.endDate < today) {
          throw new BadRequestException(
            'La fecha hasta no puede ser anterior a hoy.',
          );
        }
        this.assertWithinContract(
          wasteRequest,
          window.startDate,
          'La fecha desde',
        );
        this.assertWithinContract(
          wasteRequest,
          window.endDate,
          'La fecha hasta',
        );
        if (
          window.wastes.some(
            (waste) => !requestWasteTypes.has(waste.wasteTypeId),
          )
        ) {
          throw new BadRequestException(
            'Los residuos de la entrega deben ser de la solicitud.',
          );
        }
        await this.windows.assertNoOverlap(
          wasteRequest.organizationId,
          window,
          excludeWindowIds,
        );
      });
    }
  }

  private async refreshDeliveryFromWindows(
    wasteRequest: WasteRequest,
  ): Promise<void> {
    const active = await this.windows.findVigenteForRequest(
      wasteRequest.organizationId,
      wasteRequest.id,
    );
    const earliest = active
      .map((window) => window.startDate)
      .sort((a, b) => a.getTime() - b.getTime())[0];
    const clientDelivery = earliest
      ? await writeOrderClientDelivery(this.prisma, wasteRequest.id, {
          deliveryDate: earliest,
        })
      : {};
    await this.prisma.order.update({
      where: { id: wasteRequest.id },
      data: {
        pendienteDeProgramacion: false,
        ...clientDelivery,
      },
    });
  }

  private toWindowInput(window: ClientDeliveryWindowVehicle) {
    return {
      vehicleId: window.vehicleId,
      driverId: window.driverId,
      startDate: window.startDate,
      endDate: window.endDate,
      startTime: window.startTime,
      endTime: window.endTime,
      wastes: window.wastes.map((waste) => ({
        wasteTypeId: waste.wasteTypeId,
        quantity: waste.quantity ?? null,
        measurementUnitId: waste.measurementUnitId ?? null,
      })),
    };
  }

  private toProposalTrip(window: ClientDeliveryWindowVehicle) {
    return {
      vehicleId: window.vehicleId,
      driverId: window.driverId,
      date: window.startDate,
      time: window.startTime,
      windowEndDate: window.endDate,
      windowEndTime: window.endTime,
      wastes: window.wastes.map((waste) => ({
        wasteTypeId: waste.wasteTypeId,
        quantity: waste.quantity ?? null,
        measurementUnitId: waste.measurementUnitId ?? null,
      })),
    };
  }

  private windowWastesOf(window: DeliveryWindowRow) {
    return window.wastes.map((waste) => ({
      wasteTypeId: waste.wasteTypeId,
      quantity:
        waste.declaredQuantity === null ? null : Number(waste.declaredQuantity),
      measurementUnitId: waste.measurementUnitId,
    }));
  }

  async rescheduleDelivery(
    id: string,
    organizationId: string,
    dto: RescheduleClientDelivery,
  ): Promise<WasteRequest> {
    const wasteRequest = await this.findOne(id, organizationId);
    if (wasteRequest.requiresTransport) {
      throw new BadRequestException(
        'Solo aplica a solicitudes sin recogida (entrega en planta).',
      );
    }
    if (!isOrderInProgress(wasteRequest)) {
      throw new BadRequestException(
        'Solo se puede reprogramar la entrega de una solicitud programada o en ejecución.',
      );
    }
    const service = wasteRequest.services.find(
      (candidate) =>
        candidate.id === dto.scheduledServiceId && candidate.isClientDelivery,
    );
    if (!service) {
      throw new NotFoundException('Vehículo de la entrega no encontrado.');
    }
    await this.assertDeliveryConfirmation(wasteRequest, dto, false);
    await this.clientDeliveries.rescheduleService({
      serviceId: service.id,
      organizationId,
      clientId: wasteRequest.clientId,
      vehicleId: dto.vehicleId,
      driverId: dto.driverId,
      serviceDate: dto.date,
      pickupTime: dto.time,
      label: wasteRequest.folio,
      wastes: [],
    });
    const updated = await this.wasteRequestRepository.findById(id);
    if (!updated) throw new NotFoundException('Waste request not found');
    return this.withDeliveryDetails(updated);
  }

  private async resolveQuoteContract(
    wasteRequest: WasteRequest,
    contract: QuoteContract,
  ): Promise<QuoteContract> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: wasteRequest.organizationId },
      select: { slug: true },
    });
    const unified = usesUnifiedContract(organization?.slug);
    for (const vehicle of contract.vehicles ?? []) {
      if (unified) {
        if (
          !vehicle.nombres?.trim() ||
          !vehicle.apellidos?.trim() ||
          !vehicle.identificacion?.trim()
        ) {
          throw new BadRequestException(
            'Indica nombres, apellidos e identificación del conductor.',
          );
        }
      } else if (!vehicle.driver?.trim()) {
        throw new BadRequestException('Indica el conductor del vehículo.');
      }
    }
    if (
      wasteRequest.requiresTransport ||
      (wasteRequest.deliveryVehicleIds?.length ?? 0) === 0
    ) {
      return contract;
    }
    const rows = await this.prisma.vehicle.findMany({
      where: {
        id: { in: wasteRequest.deliveryVehicleIds },
        organizationId: wasteRequest.organizationId,
      },
      include: { vehicleType: { select: { name: true } } },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const vehicles = wasteRequest.deliveryVehicleIds
      .map((id) => byId.get(id))
      .filter((row): row is NonNullable<typeof row> => !!row);
    const provided = new Map(
      (contract.vehicles ?? []).map((vehicle) => [
        normalizePlate(vehicle.plate),
        vehicle,
      ]),
    );
    const allowed = new Set(
      vehicles.map((row) => normalizePlate(vehicleLabel(row))),
    );
    const extra = [...provided.keys()].filter((plate) => !allowed.has(plate));
    if (extra.length > 0) {
      throw new BadRequestException(
        `Las placas del contrato deben ser las de los vehículos elegidos por el cliente. Placas no válidas: ${extra.join(', ')}.`,
      );
    }
    return {
      ...contract,
      vehicles: vehicles.map((row) => {
        const given = provided.get(normalizePlate(vehicleLabel(row)));
        if (!given) {
          throw new BadRequestException(
            `Indica el conductor del vehículo ${vehicleLabel(row)}.`,
          );
        }
        if (unified) {
          return {
            plate: vehicleLabel(row),
            nombres: given.nombres,
            apellidos: given.apellidos,
            identificacion: given.identificacion,
          };
        }
        return {
          plate: vehicleLabel(row),
          vehicleType: row.vehicleType?.name ?? undefined,
          driver: given.driver ?? '',
          driverDocument: given.driverDocument,
          arl: given.arl,
        };
      }),
    };
  }

  async requireClient(
    organizationId: string,
    clientId: string,
  ): Promise<Client> {
    const client = clientId
      ? await this.clientRepository.findById(clientId)
      : null;
    if (!client || client.organizationId !== organizationId) {
      throw new NotFoundException('Cliente no encontrado.');
    }
    return client;
  }

  private async requireActiveClient(
    organizationId: string,
    clientId: string,
  ): Promise<Client> {
    const client = await this.requireClient(organizationId, clientId);
    if (!client.isActive) {
      throw new BadRequestException('El cliente está inactivo.');
    }
    return client;
  }

  private async checkClientCartera(
    organizationId: string,
    client: Client,
    options?: { fresh?: boolean },
  ): Promise<CarteraCheckResult> {
    if (!client.siesaVerified) {
      return {
        found: false,
        hasOverdue: false,
        checkFailed: false,
        clientId: client.id,
      };
    }
    const cartera = await this.carteraCheckPort.check(
      organizationId,
      client.documentNumber ?? normalizeDocumentNumber(client.document),
      options,
    );
    return { ...cartera, clientId: client.id };
  }

  private withClientRequester<T extends CreateWasteRequest>(
    dto: T,
    client: Client,
  ): T {
    return {
      ...dto,
      requesterDocumentNumber:
        client.documentNumber ?? normalizeDocumentNumber(client.document),
      requesterName: client.name,
    };
  }

  async precheck(
    organizationId: string,
    clientId: string,
  ): Promise<WasteRequestPrecheckResult> {
    const client = await this.requireActiveClient(organizationId, clientId);
    const [cartera, catalogs] = await Promise.all([
      this.checkClientCartera(organizationId, client),
      this.catalogsService.forOrganization(organizationId),
    ]);
    const requiredDocumentCodes = this.resolveRequiredDocumentCodes(
      catalogs,
      !client.siesaVerified,
    );
    const [tariffs, vehicleTariffs] = await Promise.all([
      this.tarifasResiduoService.findSelectable(organizationId, client.id),
      this.tarifasVehiculoService.findSelectable(organizationId, client.id),
    ]);
    return {
      isNewClient: !client.siesaVerified,
      hasOverdue: cartera.hasOverdue,
      carteraCheckFailed: cartera.checkFailed,
      requiredDocumentCodes,
      tariffs,
      vehicleTariffs,
      existingClient: {
        name: client.name,
        email: clientContactEmail(client),
        phone: client.phone,
        legalRepresentative: client.legalRepresentative,
        legalRepresentativeDocument: client.legalRepresentativeDocument,
        legalRepresentativeDocumentPlace:
          client.legalRepresentativeDocumentPlace,
      },
    };
  }

  async buildQuoteBreakdownFor(
    organizationId: string,
    wasteRequest: WasteRequest,
  ) {
    const catalogs = await this.catalogsService.forOrganization(organizationId);
    return buildQuoteBreakdown(wasteRequest, catalogs);
  }

  async findCatalogByWasteType(
    organizationId: string,
    wasteTypeId: string,
    clientId: string,
  ): Promise<WasteTypeCatalog> {
    const client = await this.requireClient(organizationId, clientId);
    const treatments = await this.lineRules.lineCatalog(
      organizationId,
      wasteTypeId,
    );
    const tariffs = await this.tarifasResiduoService.findSelectable(
      organizationId,
      client.id,
      { wasteTypeId },
    );
    return { treatments, tariffs };
  }

  private async resolveAutoAssignMemberId(
    organizationId: string,
    actorUserId: string | null,
  ): Promise<string | null> {
    if (!actorUserId) {
      return null;
    }
    const member = await this.prisma.member.findUnique({
      where: { organizationId_userId: { organizationId, userId: actorUserId } },
    });
    return member?.id ?? null;
  }

  async create(
    organizationId: string,
    channel: 'PORTAL' | 'INTERNAL',
    clientId: string,
    input: CreateWasteRequest,
    actorUserId: string | null = null,
  ) {
    const client = await this.requireActiveClient(organizationId, clientId);
    const dto = await this.lineRules.scopeRequest(
      organizationId,
      this.withClientRequester(input, client),
    );
    dto.generatorIds = await this.lineRules.resolveGenerators(
      organizationId,
      client.id,
      dto.generatorIds,
    );
    const [cartera, catalogs, assignedMemberId] = await Promise.all([
      this.checkClientCartera(organizationId, client),
      this.catalogsService.forOrganization(organizationId),
      channel === 'INTERNAL'
        ? this.resolveAutoAssignMemberId(organizationId, actorUserId)
        : Promise.resolve(client.idAssignedMember),
    ]);
    this.assertRutRule(catalogs, dto);
    if (!client.siesaVerified) {
      throw new BadRequestException(
        'Cliente nuevo: use el flujo de borrador con documentos obligatorios.',
      );
    }
    if (dto.requesterRut?.trim()) {
      throw new BadRequestException(
        'Debe cargar el archivo del RUT: use el flujo de borrador con documentos.',
      );
    }
    return this.persist(
      organizationId,
      channel,
      dto,
      client,
      cartera,
      null,
      assignedMemberId,
    );
  }

  async submit(
    organizationId: string,
    channel: 'PORTAL' | 'INTERNAL',
    draftId: string,
    input: CreateWasteRequest,
    actorUserId: string,
  ) {
    const draft = await this.draftsService.requireUsable(
      draftId,
      organizationId,
      channel,
      actorUserId,
    );
    const client = await this.requireActiveClient(
      organizationId,
      draft.clientId,
    );
    const dto = await this.lineRules.scopeRequest(
      organizationId,
      this.withClientRequester(input, client),
    );
    dto.generatorIds = await this.lineRules.resolveGenerators(
      organizationId,
      client.id,
      dto.generatorIds,
    );

    const [cartera, catalogs, assignedMemberId] = await Promise.all([
      this.checkClientCartera(organizationId, client),
      this.catalogsService.forOrganization(organizationId),
      channel === 'INTERNAL'
        ? this.resolveAutoAssignMemberId(organizationId, actorUserId)
        : Promise.resolve(client.idAssignedMember),
    ]);
    this.assertRutRule(catalogs, dto);

    const required = new Set<string>(
      this.resolveRequiredDocumentCodes(catalogs, !client.siesaVerified),
    );
    if (dto.requesterRut?.trim()) {
      required.add(RUT_DOCUMENT_CODE);
    }
    const catalogKinds = new Set(catalogs.requiredDocument.map((p) => p.code));
    if (required.size > 0) {
      const uploaded = await this.documentRepository.findByDraft(draft.id);
      const uploadedKinds = new Set(uploaded.map((d) => d.documentKind));
      const missing = [...required].filter(
        (code) => catalogKinds.has(code) && !uploadedKinds.has(code),
      );
      if (missing.length > 0) {
        throw new BadRequestException(
          `Faltan documentos obligatorios: ${missing.join(', ')}.`,
        );
      }
    }

    return this.persist(
      organizationId,
      channel,
      dto,
      client,
      cartera,
      draft.id,
      assignedMemberId,
    );
  }

  async assertCanManage(
    id: string,
    organizationId: string,
    actorUserId: string,
  ): Promise<WasteRequest> {
    const wasteRequest = await this.findOne(id, organizationId);
    const member = await this.prisma.member.findUnique({
      where: { organizationId_userId: { organizationId, userId: actorUserId } },
    });
    if (member?.role === 'admin') {
      return wasteRequest;
    }
    if (member && wasteRequest.assignedMemberId === member.id) {
      return wasteRequest;
    }
    throw new ForbiddenException(
      'Solo puedes modificar solicitudes asignadas a ti.',
    );
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateWasteRequest,
    actorUserId: string,
  ): Promise<WasteRequest> {
    const dto = await this.lineRules.scopeRequest(organizationId, input);
    const catalogs = await this.catalogsService.forOrganization(organizationId);
    this.assertRutRule(catalogs, dto);
    this.assertDocumentNumberRule(catalogs, dto);

    const existing = await this.assertCanManage(
      id,
      organizationId,
      actorUserId,
    );

    const items = await this.resolveItems(
      organizationId,
      existing.clientId,
      dto.items,
      keptItemPrices(existing),
    );
    const generatorIds = await this.lineRules.resolveGenerators(
      organizationId,
      existing.clientId,
      dto.generatorIds,
    );

    const aggregate = await this.resolveAggregate(
      organizationId,
      existing.clientId,
      dto,
      items,
      true,
      keptVehiclePrice(existing),
    );

    const delivery = await this.resolveDelivery(
      organizationId,
      existing.clientId,
      dto.requiresTransport,
      dto.delivery,
    );

    const updated = await this.wasteRequestRepository.update(id, {
      ...dto,
      generatorIds,
      delivery,
      items,
      ...aggregate,
      requestedKg: totalRequestedKg(items),
    });
    const client = await this.clientRepository.findById(existing.clientId);
    if (client) await this.saveLegalRepresentative(client, dto);
    return updated;
  }

  private async persist(
    organizationId: string,
    channel: 'PORTAL' | 'INTERNAL',
    dto: CreateWasteRequest,
    client: Client,
    cartera: CarteraCheckResult,
    draftId: string | null,
    assignedMemberId: string | null = null,
  ) {
    const clientId = client.id;
    const workflowVersionId =
      await this.transitions.defaultVersionId(organizationId);
    const siesaEnabled = await isSiesaEnabledFor(this.prisma, organizationId);
    const clientVerified = client.siesaVerified || !siesaEnabled;
    const next = await this.transitions.resolve({
      organizationId,
      orderId: null,
      workflowVersionId,
      from: null,
      action: 'SUBMIT',
      actorUserId: null,
      endpointPermission: null,
      snapshot: null,
      facts: {
        'cliente-verificado': clientVerified,
        'cartera-al-dia': !cartera.checkFailed && !cartera.hasOverdue,
      },
    });
    const entry = this.resolveEntry(next, clientVerified, cartera);
    const items = await this.resolveItems(organizationId, clientId, dto.items);
    const delivery = await this.resolveDelivery(
      organizationId,
      clientId,
      dto.requiresTransport,
      dto.delivery,
    );

    const aggregate = await this.resolveAggregate(
      organizationId,
      clientId,
      dto,
      items,
      channel === 'INTERNAL',
    );

    const created = await this.wasteRequestRepository.create(organizationId, {
      ...dto,
      delivery: delivery ?? null,
      channel,
      status: entry.status,
      statusReason: entry.statusReason,
      pendienteDeProgramacion: entry.pendienteDeProgramacion,
      workflowVersionId,
      transition: next.record,
      clientId,
      ...aggregate,
      requestedKg: totalRequestedKg(items),
      items,
      carteraHasOverdue:
        cartera.found && !cartera.checkFailed ? cartera.hasOverdue : null,
      carteraCheckFailed: cartera.checkFailed,
      carteraCheckedAt: new Date(),
      draftId,
      assignedMemberId,
    });
    await this.saveLegalRepresentative(client, dto);

    if (next.category === 'BLOCKED') {
      let notification: Promise<void> | null = null;
      if (!clientVerified) {
        notification = this.notificationsService.notifyNewClientToVerify(
          organizationId,
          created,
        );
      } else if (cartera.checkFailed) {
        notification = this.notificationsService.notifyPendingSiesaValidation(
          organizationId,
          created,
        );
      } else if (cartera.hasOverdue) {
        notification = this.notificationsService.notifyCarteraRetained(
          organizationId,
          created,
        );
      }
      notification?.catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `No se pudo enviar la notificación de solicitud bloqueada ${created.folio}: ${message}`,
        );
      });
    }

    return created;
  }

  private async resolveItems(
    organizationId: string,
    clientId: string | null,
    items: CreateWasteRequest['items'],
    kept: Map<string, KeptPrice> = new Map(),
  ): Promise<WasteRequestItemToCreate[]> {
    const resolved = await Promise.all(
      items.map(async (item) => {
        const { treatmentId, disposalSiteId } =
          await this.lineRules.resolveLine(organizationId, {
            wasteTypeId: item.wasteTypeId,
            treatmentId: item.treatmentId,
            disposalSiteId: item.disposalSiteId,
          });
        const measurementUnitId = await this.resolveMeasurementUnitId(
          organizationId,
          item.wasteTypeId,
          item.measurementUnitId,
        );
        const pricing = await this.resolveItemPricing(
          organizationId,
          clientId,
          item.wasteTypeId,
          treatmentId,
          item.tarifaResiduoId,
          item.approximateQuantity,
          measurementUnitId,
          item.tarifaResiduoId ? kept.get(item.tarifaResiduoId) : undefined,
        );
        return {
          ...item,
          tarifaResiduoId: item.tarifaResiduoId ?? null,
          treatmentId,
          disposalSiteId,
          measurementUnitId,
          tariffValue: pricing.tariffValue,
          listTariffValue: pricing.listTariffValue,
          lineValue: pricing.lineValue,
        };
      }),
    );
    const units = await this.prisma.parameter.findMany({
      where: {
        id: {
          in: [...new Set(resolved.map((item) => item.measurementUnitId))],
        },
      },
      select: { id: true, attributes: true },
    });
    const factorOf = new Map(
      units.map((unit) => [
        unit.id,
        unitFactor({
          id: unit.id,
          attributes: unit.attributes as Record<string, unknown> | null,
        }),
      ]),
    );
    return resolved.map((item) => ({
      ...item,
      requestedKg: requestedKgOf(
        item.approximateQuantity,
        factorOf.get(item.measurementUnitId) ?? null,
      ),
    }));
  }

  private async resolveAggregate(
    organizationId: string,
    clientId: string | null,
    dto: CreateWasteRequest,
    items: WasteRequestItemToCreate[],
    requireAxleConfiguration: boolean,
    keptVehicle: (KeptPrice & { id: string }) | null = null,
  ): Promise<{
    tariffValue: number | null;
    tripsCount: number | null;
    tarifaVehiculoId: string | null;
    vehicleTariffValue: number | null;
    listVehicleTariffValue: number | null;
    transportValue: number | null;
    axleConfigurationId?: string | null;
  }> {
    let tripsCount: number | null = dto.manualTrips ?? null;
    const weighingEnabled = await isModuleEnabled(
      this.prisma,
      organizationId,
      'WEIGHING',
    );
    if (dto.requiresTransport) {
      const axle = await this.resolveAxleConfiguration(
        organizationId,
        dto,
        requireAxleConfiguration,
        weighingEnabled,
      );
      if (tripsCount === null && axle) {
        if (axle.pesoMaximoKg === null || axle.pesoMaximoKg <= 0) {
          throw new BadRequestException(
            'La configuración de ejes no tiene peso máximo configurado.',
          );
        }
        const kgUnitId = await this.resolveKgUnitId(organizationId);
        if (!kgUnitId) {
          throw new BadRequestException(
            'No existe la unidad de medida KG en la organización.',
          );
        }
        const totalKg = await this.sumQuantitiesInUnit(
          items.map((item) => ({
            quantity: item.approximateQuantity,
            measurementUnitId: item.measurementUnitId,
          })),
          kgUnitId,
        );
        tripsCount = Math.ceil(totalKg / axle.pesoMaximoKg);
      }
    }

    const resolvedVehicleTariff = await this.resolveVehicleTariff(
      organizationId,
      clientId,
      dto,
    );
    const vehicleTariff =
      resolvedVehicleTariff && keptVehicle?.id === resolvedVehicleTariff.id
        ? {
            id: resolvedVehicleTariff.id,
            value: keptVehicle.value,
            listValue: keptVehicle.listValue,
          }
        : resolvedVehicleTariff;
    const vehicleTariffValue = vehicleTariff?.value ?? null;
    const transportValue =
      vehicleTariffValue !== null && tripsCount !== null
        ? roundMoney(tripsCount * vehicleTariffValue)
        : null;

    const pricedItems = items.filter((item) => item.lineValue !== null);
    const tariffValue =
      pricedItems.length === 0 && transportValue === null
        ? null
        : roundMoney(
            pricedItems.reduce((sum, item) => sum + (item.lineValue ?? 0), 0) +
              (transportValue ?? 0),
          );

    return {
      tariffValue,
      ...(weighingEnabled ? {} : { axleConfigurationId: undefined }),
      tripsCount,
      tarifaVehiculoId: vehicleTariff?.id ?? null,
      vehicleTariffValue,
      listVehicleTariffValue: vehicleTariff?.listValue ?? null,
      transportValue,
    };
  }

  private async resolveVehicleTariff(
    organizationId: string,
    clientId: string | null,
    dto: CreateWasteRequest,
  ): Promise<{ id: string; value: number; listValue: number } | null> {
    if (!dto.requiresTransport || !dto.tarifaVehiculoId) return null;
    if (!dto.vehicleTypeId) {
      throw new BadRequestException(
        'Seleccione el tipo de vehículo para aplicar la tarifa de transporte.',
      );
    }
    const selectable = await this.tarifasVehiculoService.findSelectable(
      organizationId,
      clientId,
      { vehicleTypeId: dto.vehicleTypeId },
    );
    const tariff = selectable.find((t) => t.id === dto.tarifaVehiculoId);
    if (!tariff) {
      throw new BadRequestException(
        'La tarifa de vehículo no es válida para el tipo de vehículo seleccionado.',
      );
    }
    return {
      id: tariff.id,
      value: roundMoney(tariff.value),
      listValue: roundMoney(tariff.listValue),
    };
  }

  private assertRutRule(
    catalogs: WasteRequestCatalogs,
    dto: CreateWasteRequest,
  ) {
    const code = this.catalogsService.documentTypeCode(
      catalogs,
      dto.requesterDocumentTypeId,
    );
    if (isRutRequired(code) && !dto.requesterRut?.trim()) {
      throw new BadRequestException(RUT_REQUIRED_MESSAGE);
    }
  }

  private assertDocumentNumberRule(
    catalogs: WasteRequestCatalogs,
    dto: CreateWasteRequest,
  ) {
    const code = this.catalogsService.documentTypeCode(
      catalogs,
      dto.requesterDocumentTypeId,
    );
    const error = documentNumberError(code, dto.requesterDocumentNumber);
    if (error) {
      throw new BadRequestException(error);
    }
  }

  private async resolveItemPricing(
    organizationId: string,
    clientId: string | null,
    wasteTypeId: string,
    treatmentId: string | null,
    tarifaResiduoId: string | null | undefined,
    quantity: number,
    measurementUnitId: string,
    kept?: KeptPrice,
  ): Promise<{
    tariffValue: number | null;
    listTariffValue: number | null;
    lineValue: number | null;
  }> {
    if (!tarifaResiduoId) {
      return { tariffValue: null, listTariffValue: null, lineValue: null };
    }
    const filter = await this.lineRules.tariffFilter(organizationId, {
      wasteTypeId,
      treatmentId,
    });
    const selectable = await this.tarifasResiduoService.findSelectable(
      organizationId,
      clientId,
      filter,
    );
    const tariff = selectable.find((t) => t.id === tarifaResiduoId);
    if (!tariff) {
      throw new BadRequestException(
        'La tarifa de residuo no es válida para el residuo y tratamiento seleccionados.',
      );
    }
    const converted = await this.convertToTariffUnit(
      quantity,
      measurementUnitId,
      tariff.measurementUnitId,
      tariff.name,
    );
    const value = kept ? kept.value : roundMoney(tariff.value);
    return {
      tariffValue: value,
      listTariffValue: kept ? kept.listValue : roundMoney(tariff.listValue),
      lineValue: roundMoney(converted * value),
    };
  }

  private async convertToTariffUnit(
    quantity: number,
    fromUnitId: string,
    toUnitId: string,
    tariffName: string,
  ): Promise<number> {
    if (fromUnitId === toUnitId) return quantity;
    const units = await this.prisma.parameter.findMany({
      where: { id: { in: [fromUnitId, toUnitId] } },
      select: { id: true, name: true, attributes: true },
    });
    const from = units.find((unit) => unit.id === fromUnitId);
    const to = units.find((unit) => unit.id === toUnitId);
    try {
      return convertQuantity(
        quantity,
        from && {
          id: from.id,
          attributes: from.attributes as Record<string, unknown>,
        },
        to && {
          id: to.id,
          attributes: to.attributes as Record<string, unknown>,
        },
      );
    } catch (error) {
      if (error instanceof MeasurementUnitConversionError) {
        throw new BadRequestException(
          `No se puede convertir la cantidad de "${from?.name ?? 'la unidad del ítem'}" a "${to?.name ?? 'la unidad de la tarifa'}" de la tarifa "${tariffName}": falta el factor de conversión.`,
        );
      }
      throw error;
    }
  }

  private async resolveAxleConfiguration(
    organizationId: string,
    dto: CreateWasteRequest,
    required: boolean,
    weighingEnabled: boolean,
  ) {
    if (dto.vehicleTypeId) {
      const vehicleType = await this.prisma.parameter.findFirst({
        where: {
          id: dto.vehicleTypeId,
          organizationId,
          deletedAt: null,
          active: true,
          parameterType: { code: WASTE_REQUEST_CATALOG_CODES.vehicleType },
        },
        select: { id: true },
      });
      if (!vehicleType) {
        throw new BadRequestException('Tipo de vehículo no válido.');
      }
    }
    if (!weighingEnabled) {
      if (dto.manualTrips || !required) return null;
      throw new BadRequestException('Indique la cantidad de viajes.');
    }
    if (!dto.axleConfigurationId) {
      if (dto.manualTrips || !required) return null;
      throw new BadRequestException(
        'Seleccione la configuración de ejes del vehículo.',
      );
    }
    const axle = await this.axleConfigurationsService.findById(
      organizationId,
      dto.axleConfigurationId,
    );
    if (
      !axle ||
      !axle.active ||
      (dto.vehicleTypeId && axle.vehicleTypeId !== dto.vehicleTypeId)
    ) {
      throw new BadRequestException(
        'La configuración de ejes no es válida para el tipo de vehículo seleccionado.',
      );
    }
    return axle;
  }

  private async resolveKgUnitId(
    organizationId: string,
  ): Promise<string | null> {
    const unit = await this.prisma.parameter.findFirst({
      where: {
        organizationId,
        code: 'KG',
        deletedAt: null,
        parameterType: { code: WASTE_REQUEST_CATALOG_CODES.measurementUnit },
      },
      select: { id: true },
    });
    return unit?.id ?? null;
  }

  private async sumQuantitiesInUnit(
    quantities: { quantity: number; measurementUnitId: string }[],
    targetUnitId: string | null,
  ): Promise<number> {
    if (!targetUnitId) {
      return quantities.reduce((sum, item) => sum + item.quantity, 0);
    }
    const unitIds = [
      ...new Set([targetUnitId, ...quantities.map((q) => q.measurementUnitId)]),
    ];
    const units = await this.prisma.parameter.findMany({
      where: { id: { in: unitIds } },
      select: { id: true, attributes: true },
    });
    const unitsById = new Map(
      units.map((unit) => [
        unit.id,
        {
          id: unit.id,
          attributes: unit.attributes as Record<string, unknown>,
        },
      ]),
    );
    const target = unitsById.get(targetUnitId);
    if (!target) {
      throw new BadRequestException(
        'La unidad de capacidad del vehículo no existe.',
      );
    }
    try {
      return sumInUnit(quantities, target, unitsById);
    } catch (error) {
      if (error instanceof MeasurementUnitConversionError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  private async resolveVehicleCapacityUnitId(
    organizationId: string,
    vehicleId: string | null | undefined,
  ): Promise<string | null> {
    if (!vehicleId) return null;
    return this.resolveKgUnitId(organizationId);
  }

  private resolveEntry(
    next: ResolvedOrderTransition,
    siesaVerified: boolean,
    cartera: CarteraCheckResult,
  ): {
    status: WasteRequestStatus;
    statusReason: string | null;
    pendienteDeProgramacion: boolean;
  } {
    if (next.category === 'BLOCKED') {
      return {
        status: next.to,
        statusReason: siesaVerified
          ? this.resolveCreationStatusReason(cartera)
          : NEW_CLIENT_ENTRY_REASON,
        pendienteDeProgramacion: false,
      };
    }
    return {
      status: next.to,
      statusReason:
        next.category === 'SCHEDULED' ? EXISTING_CLIENT_ENTRY_REASON : null,
      pendienteDeProgramacion: next.category === 'SCHEDULED',
    };
  }

  private resolveRequiredDocumentCodes(
    catalogs: WasteRequestCatalogs,
    newClient: boolean,
  ): string[] {
    if (newClient) {
      return this.catalogsService.requiredDocumentCodes(catalogs);
    }
    return [RUT_DOCUMENT_CODE];
  }

  private resolveCreationStatusReason(
    cartera: CarteraCheckResult,
  ): string | null {
    if (cartera.checkFailed) {
      return 'Pendiente de validación de cartera: no fue posible confirmar el estado del cliente en Siesa en este momento.';
    }
    if (cartera.hasOverdue) {
      return 'Cliente con cartera pendiente en Siesa.';
    }
    return null;
  }

  private async resolveMeasurementUnitId(
    organizationId: string,
    wasteTypeId: string,
    clientValue: string,
  ): Promise<string> {
    const wasteType = await this.prisma.itemType.findFirst({
      where: { id: wasteTypeId, organizationId, active: true, deletedAt: null },
      select: { defaultMeasurementUnitId: true, lockMeasurementUnit: true },
    });
    if (!wasteType) {
      throw new BadRequestException('Tipo de residuo no válido.');
    }
    return wasteType.lockMeasurementUnit && wasteType.defaultMeasurementUnitId
      ? wasteType.defaultMeasurementUnitId
      : clientValue;
  }

  async findAll(
    organizationId: string,
    status?: string,
    search?: string,
    limit?: number,
    offset?: number,
    clientId?: string,
    treatmentId?: string,
    wasteTypeId?: string,
    clientStatus?: WasteRequestClientStatus,
    assignedMemberId?: string,
    overdue?: boolean,
    readyToClose?: boolean,
    requiresTransport?: boolean,
  ) {
    const page = await this.wasteRequestRepository.findAll(organizationId, {
      status,
      search,
      clientId,
      treatmentId,
      wasteTypeId,
      clientStatus,
      assignedMemberId,
      overdue,
      readyToClose,
      requiresTransport,
      limit: Math.min(limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: offset ?? 0,
    });
    return {
      ...page,
      items: await this.progressService.withStoredProgress(
        await this.attachDocsPendientes(organizationId, page.items),
      ),
    };
  }

  async findOneWithProgress(id: string, organizationId: string) {
    return this.progressService.withProgress(
      await this.findOne(id, organizationId),
    );
  }

  async findOne(id: string, organizationId: string) {
    const wasteRequest = await this.wasteRequestRepository.findById(id);
    if (!wasteRequest || wasteRequest.organizationId !== organizationId) {
      throw new NotFoundException('Waste request not found');
    }
    const [withDocsPendientes] = await this.attachDocsPendientes(
      organizationId,
      [wasteRequest],
    );
    const statusChangedByName = wasteRequest.statusChangedBy
      ? ((
          await this.prisma.user.findUnique({
            where: { id: wasteRequest.statusChangedBy },
            select: { name: true },
          })
        )?.name ?? null)
      : null;
    const detailed = await this.withDeliveryDetails(withDocsPendientes, true);
    return { ...detailed, statusChangedByName };
  }

  private async attachDocsPendientes(
    organizationId: string,
    requests: WasteRequest[],
  ): Promise<(WasteRequest & { docsPendientes: boolean })[]> {
    const newClientRequests = requests.filter((r) => !r.clientSiesaVerified);
    if (newClientRequests.length === 0) {
      return requests.map((r) => ({ ...r, docsPendientes: false }));
    }
    const catalogs = await this.catalogsService.forOrganization(organizationId);
    const requiredCodes = this.catalogsService.requiredDocumentCodes(catalogs);
    const missingById = new Map<string, boolean>();
    if (requiredCodes.length > 0) {
      const docs = await this.documentRepository.findByWasteRequestIds(
        newClientRequests.map((r) => r.id),
      );
      const uploadedKindsByRequestId = new Map<string, Set<string>>();
      for (const doc of docs) {
        if (!doc.wasteRequestId) continue;
        const bucket = uploadedKindsByRequestId.get(doc.wasteRequestId);
        if (bucket) bucket.add(doc.documentKind);
        else
          uploadedKindsByRequestId.set(
            doc.wasteRequestId,
            new Set([doc.documentKind]),
          );
      }
      for (const r of newClientRequests) {
        const uploadedKinds = uploadedKindsByRequestId.get(r.id) ?? new Set();
        missingById.set(
          r.id,
          requiredCodes.some((code) => !uploadedKinds.has(code)),
        );
      }
    }
    return requests.map((r) => ({
      ...r,
      docsPendientes: missingById.get(r.id) ?? false,
    }));
  }

  async remove(id: string, organizationId: string) {
    await this.findOne(id, organizationId);
    return this.wasteRequestRepository.remove(id);
  }

  async exportCsv(
    organizationId: string,
    status?: string,
    search?: string,
  ): Promise<string> {
    const { items } = await this.wasteRequestRepository.findAll(
      organizationId,
      { status, search, limit: EXPORT_LIMIT, offset: 0 },
    );
    const catalogs = await this.catalogsService.forOrganization(organizationId);
    const nameById = (
      list: { id: string; name: string }[],
      id: string | null,
    ) => (id ? (list.find((p) => p.id === id)?.name ?? id) : '');

    const rows = items.map((wr) => [
      wr.folio,
      wr.status,
      wr.channel,
      nameById(catalogs.documentType, wr.requesterDocumentTypeId),
      wr.requesterDocumentNumber,
      wr.requesterRut ?? '',
      wr.requesterName,
      wr.requesterEmail,
      wr.requesterPhone,
      wr.items.map((i) => i.wasteType?.name ?? i.wasteTypeId).join(', '),
      wr.items.map((i) => String(i.approximateQuantity)).join(', '),
      wr.items
        .map((i) => nameById(catalogs.measurementUnit, i.measurementUnitId))
        .join(', '),
      wr.requiresTransport ? 'Sí' : 'No',
      wr.pickupAddress ?? '',
      wr.pickupDepartment ?? '',
      wr.pickupCity ?? '',
      nameById(catalogs.pickupFrequency, wr.pickupFrequencyId),
      wr.pickupStartDate?.toISOString() ?? '',
      (wr.pickupWeekdays ?? []).join('|'),
      wr.tariffValue !== null ? String(wr.tariffValue) : '',
      wr.submittedAt.toISOString(),
    ]);

    return toCsv([CSV_HEADER, ...rows]);
  }

  async revalidateClient(
    id: string,
    organizationId: string,
    actorUserId: string | null,
    source: 'manual' | 'siesa-sync' = 'manual',
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (!(await this.awaitsErpClient(wasteRequest))) {
      throw new BadRequestException(
        'Solo aplica a solicitudes pendientes de creación en Siesa.',
      );
    }
    const client = await this.requireClient(
      organizationId,
      wasteRequest.clientId,
    );
    if (!client.siesaVerified) {
      throw new BadRequestException(
        'El cliente aún no está creado en Siesa. Sincroniza los clientes con Siesa y vuelve a intentarlo.',
      );
    }
    const cartera = await this.checkClientCartera(organizationId, client, {
      fresh: true,
    });
    if (cartera.checkFailed) {
      throw new BadRequestException(
        'No fue posible consultar la cartera del cliente en Siesa; se reintentará en la próxima sincronización.',
      );
    }
    const origin =
      source === 'siesa-sync'
        ? 'sincronización automática'
        : 'revalidación manual';
    const next = await this.nextStatus(wasteRequest, {
      action: 'ERP_CLIENT_CREATED',
      actorUserId,
      endpointPermission:
        source === 'manual' ? 'wasteRequest:validateClient' : null,
      facts: {
        'cliente-verificado': client.siesaVerified,
        'cartera-consultable': !cartera.checkFailed,
        'cartera-al-dia': !cartera.hasOverdue,
      },
    });

    if (next.category === 'BLOCKED') {
      const blocked = await this.wasteRequestRepository.updateStatus(id, {
        status: next.to,
        transition: next.record,
        expectedStatus: wasteRequest.status,
        pendienteDeProgramacion: false,
        carteraHasOverdue: true,
        carteraCheckFailed: false,
        carteraCheckedAt: new Date(),
        statusReason: `Cliente creado en Siesa con cartera pendiente (${origin}).`,
        statusChangedAt: new Date(),
        statusChangedBy: actorUserId,
      });
      try {
        await this.notificationsService.notifyCarteraRetained(
          organizationId,
          blocked,
        );
      } catch (error) {
        this.logger.warn(
          `No se pudo enviar la notificación de cartera retenida ${blocked.folio}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      return blocked;
    }

    const validated = await this.wasteRequestRepository.updateStatus(id, {
      status: next.to,
      transition: next.record,
      expectedStatus: wasteRequest.status,
      pendienteDeProgramacion: true,
      carteraHasOverdue: cartera.found ? false : null,
      carteraCheckFailed: false,
      carteraCheckedAt: new Date(),
      statusReason: `Cliente validado y creado en Siesa (${origin}).`,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
    });
    return validated;
  }

  private async resolveEstimatedLoad(
    organizationId: string,
    wasteRequest: WasteRequest,
    vehicleId?: string | null,
  ): Promise<number> {
    const targetUnitId = await this.resolveVehicleCapacityUnitId(
      organizationId,
      vehicleId,
    );
    const fromItems = await this.sumQuantitiesInUnit(
      wasteRequest.items.map((item) => ({
        quantity: Number(item.approximateQuantity),
        measurementUnitId: item.measurementUnitId,
      })),
      targetUnitId,
    );
    if (fromItems > 0) return fromItems;
    return (
      (await this.exclusiveDemand.estimateClientDailyLoad(
        organizationId,
        wasteRequest.clientId,
        wasteRequest.id,
        targetUnitId,
      )) ?? 0
    );
  }

  private async resolveCartera(
    organizationId: string,
    clientId: string,
  ): Promise<CarteraCheckResult | null> {
    const client = await this.clientRepository.findById(clientId);
    if (!client?.siesaVerified) return null;
    return this.checkClientCartera(organizationId, client, { fresh: true });
  }

  private async refreshCarteraSnapshot(
    wasteRequest: WasteRequest,
  ): Promise<CarteraCheckResult | null> {
    const cartera = await this.resolveCartera(
      wasteRequest.organizationId,
      wasteRequest.clientId,
    );
    if (
      cartera &&
      !isOrderClosedCategory(wasteRequest.workflowState.category)
    ) {
      await this.wasteRequestRepository.updateCartera(
        wasteRequest.id,
        this.toCarteraUpdate(cartera, wasteRequest.updatedAt),
      );
    }
    return cartera;
  }

  private toCarteraUpdate(
    cartera: CarteraCheckResult,
    updatedAt: Date,
  ): WasteRequestCarteraUpdate {
    if (cartera.checkFailed) {
      return { carteraCheckFailed: true, updatedAt };
    }
    if (!cartera.found) {
      return { carteraCheckFailed: false, updatedAt };
    }
    return {
      carteraHasOverdue: cartera.hasOverdue,
      carteraCheckFailed: false,
      carteraCheckedAt: new Date(),
      updatedAt,
    };
  }

  async refreshCartera(id: string, organizationId: string) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (
      !wasteRequest.clientSiesaVerified ||
      isOrderClosedCategory(wasteRequest.workflowState.category)
    ) {
      return wasteRequest;
    }
    const cartera = await this.refreshCarteraSnapshot(wasteRequest);
    if (!cartera) {
      return wasteRequest;
    }
    return this.findOne(id, organizationId);
  }

  private async findQuotableTransport(id: string, organizationId: string) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (!(await this.transitions.offers(wasteRequest, 'QUOTE_SEND'))) {
      throw new BadRequestException(
        'Solo aplica a solicitudes pendientes de cotización.',
      );
    }
    if (!wasteRequest.requiresTransport) {
      throw new BadRequestException('La solicitud no requiere transporte.');
    }
    return wasteRequest;
  }

  async setQuoteTrips(id: string, organizationId: string, trips: number) {
    await this.findQuotableTransport(id, organizationId);
    if (await isModuleEnabled(this.prisma, organizationId, 'WEIGHING')) {
      throw new BadRequestException(
        'Los viajes se calculan con la configuración de ejes.',
      );
    }
    await this.wasteRequestRepository.setManualTrips(id, trips);
    return this.refreshQuoteTariffs(id, organizationId);
  }

  async setQuoteAxleConfiguration(
    id: string,
    organizationId: string,
    axleConfigurationId: string,
  ) {
    const wasteRequest = await this.findQuotableTransport(id, organizationId);
    if (!(await isModuleEnabled(this.prisma, organizationId, 'WEIGHING'))) {
      throw new BadRequestException(
        'La configuración de ejes requiere el módulo Báscula.',
      );
    }
    const axle = await this.axleConfigurationsService.findById(
      organizationId,
      axleConfigurationId,
    );
    if (
      !axle ||
      !axle.active ||
      axle.vehicleTypeId !== wasteRequest.vehicleTypeId
    ) {
      throw new BadRequestException(
        'La configuración de ejes no es válida para el tipo de vehículo de la solicitud.',
      );
    }
    if (axle.pesoMaximoKg === null || axle.pesoMaximoKg <= 0) {
      throw new BadRequestException(
        'La configuración de ejes no tiene peso máximo configurado.',
      );
    }
    const kgUnitId = await this.resolveKgUnitId(organizationId);
    if (!kgUnitId) {
      throw new BadRequestException(
        'No existe la unidad de medida KG en la organización.',
      );
    }
    const totalKg = await this.sumQuantitiesInUnit(
      wasteRequest.items.map((item) => ({
        quantity: Number(item.approximateQuantity),
        measurementUnitId: item.measurementUnitId,
      })),
      kgUnitId,
    );
    await this.wasteRequestRepository.setAxleConfiguration(
      id,
      axle.id,
      Math.ceil(totalKg / axle.pesoMaximoKg),
    );
    return this.refreshQuoteTariffs(id, organizationId);
  }

  async refreshQuoteTariffs(id: string, organizationId: string) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (!(await this.transitions.offers(wasteRequest, 'QUOTE_SEND'))) {
      return this.progressService.withProgress(wasteRequest);
    }
    const assignments: WasteRequestItemTariffAssignment[] = [];
    for (const item of wasteRequest.items) {
      const candidates = await this.tarifasResiduoService.findSelectable(
        organizationId,
        wasteRequest.clientId,
        {
          wasteTypeId: item.wasteTypeId,
          ...(item.treatmentId ? { tratamientoId: item.treatmentId } : {}),
        },
      );
      const tariff =
        candidates.find((candidate) => candidate.id === item.tarifaResiduoId) ??
        candidates.find(
          (candidate) => candidate.measurementUnitId === item.measurementUnitId,
        ) ??
        candidates[0];
      if (!tariff) {
        if (item.tarifaResiduoId) {
          assignments.push({
            id: item.id,
            tarifaResiduoId: null,
            tariffValue: null,
            listTariffValue: null,
            lineValue: null,
            treatmentId: item.treatmentId,
            disposalSiteId: item.disposalSiteId,
          });
        }
        continue;
      }
      const { treatmentId, disposalSiteId } =
        await this.lineRules.completeFromTariff(
          {
            wasteTypeId: item.wasteTypeId,
            treatmentId: item.treatmentId,
            disposalSiteId: item.disposalSiteId,
          },
          tariff.tratamientoId,
        );
      const converted = await this.convertToTariffUnit(
        Number(item.approximateQuantity),
        item.measurementUnitId,
        tariff.measurementUnitId,
        tariff.name,
      );
      const next = {
        tarifaResiduoId: tariff.id,
        tariffValue: roundMoney(tariff.value),
        listTariffValue: roundMoney(tariff.listValue),
        lineValue: roundMoney(converted * tariff.value),
      };
      if (
        next.tarifaResiduoId === item.tarifaResiduoId &&
        next.tariffValue === item.tariffValue &&
        next.listTariffValue === item.listTariffValue &&
        next.lineValue === item.lineValue
      ) {
        continue;
      }
      assignments.push({ id: item.id, ...next, treatmentId, disposalSiteId });
    }
    const transport = await this.resolveQuoteTransportTariff(
      organizationId,
      wasteRequest,
    );
    if (assignments.length === 0 && !transport) {
      return this.progressService.withProgress(wasteRequest);
    }
    await this.wasteRequestRepository.assignTariffs(id, assignments, transport);
    return this.findOneWithProgress(id, organizationId);
  }

  private async resolveQuoteTransportTariff(
    organizationId: string,
    wasteRequest: WasteRequest,
  ): Promise<WasteRequestTransportTariffAssignment | null> {
    if (!wasteRequest.requiresTransport || !wasteRequest.vehicleTypeId) {
      return null;
    }
    const candidates = await this.tarifasVehiculoService.findSelectable(
      organizationId,
      wasteRequest.clientId,
      { vehicleTypeId: wasteRequest.vehicleTypeId },
    );
    const tariff =
      candidates.find(
        (candidate) => candidate.id === wasteRequest.tarifaVehiculoId,
      ) ??
      candidates[0] ??
      null;
    const vehicleTariffValue = tariff ? roundMoney(tariff.value) : null;
    const next: WasteRequestTransportTariffAssignment = {
      tarifaVehiculoId: tariff?.id ?? null,
      vehicleTariffValue,
      listVehicleTariffValue: tariff ? roundMoney(tariff.listValue) : null,
      transportValue:
        vehicleTariffValue !== null && wasteRequest.tripsCount !== null
          ? roundMoney(wasteRequest.tripsCount * vehicleTariffValue)
          : null,
    };
    const unchanged =
      next.tarifaVehiculoId === wasteRequest.tarifaVehiculoId &&
      next.vehicleTariffValue === wasteRequest.vehicleTariffValue &&
      next.listVehicleTariffValue === wasteRequest.listVehicleTariffValue &&
      next.transportValue === wasteRequest.transportValue;
    return unchanged ? null : next;
  }

  async checkCarteraForScheduling(
    id: string,
    organizationId: string,
  ): Promise<{ hasOverdue: boolean; checkFailed: boolean }> {
    const wasteRequest = await this.findOne(id, organizationId);
    const cartera = await this.refreshCarteraSnapshot(wasteRequest);
    return {
      hasOverdue: cartera?.hasOverdue ?? false,
      checkFailed: cartera?.checkFailed ?? false,
    };
  }

  async confirmScheduling(
    id: string,
    organizationId: string,
    dto: ScheduleWasteRequest,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (!wasteRequest.requiresTransport) {
      throw new BadRequestException(
        'Las entregas en planta se programan con la flota del cliente desde Reprogramar entrega.',
      );
    }
    if (
      !isOrderInProgress(wasteRequest) ||
      !wasteRequest.pendienteDeProgramacion
    ) {
      throw new BadRequestException(
        'Solo aplica a solicitudes programadas o en ejecución pendientes de programación.',
      );
    }

    await this.assertSchedulableVehicles(wasteRequest, dto.vehicles);
    await this.refreshCarteraSnapshot(wasteRequest);

    const { services, notification } = await this.scheduleBiogerVehicles(
      wasteRequest,
      dto.vehicles,
      dto.notificationEmail ?? null,
    );

    await this.wasteRequestRepository.updateStatus(id, {
      pendienteDeProgramacion: services.length === 0,
    });

    await this.progressService.recompute(organizationId, id);
    return {
      wasteRequest: await this.findOne(id, organizationId),
      notification,
    };
  }

  async addVehicle(
    id: string,
    organizationId: string,
    dto: AddWasteRequestVehicle,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    this.assertBiogerVehiclesEditable(wasteRequest);
    const active = wasteRequest.services.filter(
      (service) => service.status !== 'CANCELADO',
    );
    if (active.length >= WASTE_REQUEST_MAX_VEHICLES) {
      throw new BadRequestException(
        `La solicitud ya tiene el máximo de ${WASTE_REQUEST_MAX_VEHICLES} vehículos.`,
      );
    }
    await this.assertSchedulableVehicles(wasteRequest, [dto]);
    await this.refreshCarteraSnapshot(wasteRequest);
    const { notification } = await this.scheduleBiogerVehicles(
      wasteRequest,
      [dto],
      dto.notificationEmail ?? null,
    );
    await this.wasteRequestRepository.updateStatus(id, {
      pendienteDeProgramacion: false,
    });
    await this.progressService.recompute(organizationId, id);
    return {
      wasteRequest: await this.findOne(id, organizationId),
      notification,
    };
  }

  async rescheduleVehicle(
    id: string,
    organizationId: string,
    serviceId: string,
    dto: UpdateWasteRequestVehicle,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    this.assertBiogerVehiclesEditable(wasteRequest);
    this.requireRequestService(wasteRequest, serviceId);
    await this.assertSchedulableVehicles(wasteRequest, [
      { vehicleId: dto.vehicleId, pickupDate: dto.pickupDate },
    ]);
    const { notification } = await this.scheduledServicesService.update(
      serviceId,
      organizationId,
      {
        vehicleId: dto.vehicleId,
        driverId: dto.driverId,
        driverName: dto.driverName.trim(),
        serviceDate: dto.pickupDate,
        pickupTime: dto.pickupTime,
      },
    );
    return {
      wasteRequest: await this.findOne(id, organizationId),
      notification,
    };
  }

  async cancelVehicle(
    id: string,
    organizationId: string,
    serviceId: string,
    reason: string,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (!isOrderInProgress(wasteRequest)) {
      throw new BadRequestException(
        'Solo se pueden cancelar vehículos de una solicitud programada o en ejecución.',
      );
    }
    this.requireRequestService(wasteRequest, serviceId);
    await this.scheduledServicesService.cancelRequestService(
      serviceId,
      organizationId,
      wasteRequest.id,
    );
    this.logger.log(
      `Vehículo ${serviceId} cancelado en ${wasteRequest.folio}: ${reason}`,
    );
    return this.findOne(id, organizationId);
  }

  async syncAfterServiceChange(
    organizationId: string,
    wasteRequestId: string,
  ): Promise<void> {
    await this.progressService.recompute(organizationId, wasteRequestId);
  }

  private assertBiogerVehiclesEditable(wasteRequest: WasteRequest): void {
    if (!wasteRequest.requiresTransport) {
      throw new BadRequestException(
        'Las entregas en planta se programan con la flota del cliente.',
      );
    }
    if (!isOrderInProgress(wasteRequest)) {
      throw new BadRequestException(
        'Solo se pueden gestionar vehículos de una solicitud programada o en ejecución.',
      );
    }
  }

  private requireRequestService(wasteRequest: WasteRequest, serviceId: string) {
    const service = wasteRequest.services.find(
      (candidate) => candidate.id === serviceId,
    );
    if (!service) {
      throw new NotFoundException('Vehículo no encontrado en la solicitud.');
    }
    return service;
  }

  private assertWithinContract(
    wasteRequest: WasteRequest,
    date: string,
    subject: string,
  ): void {
    const start = wasteRequest.contractStartDate?.toISOString().slice(0, 10);
    const end = wasteRequest.contractEndDate?.toISOString().slice(0, 10);
    if ((start && date < start) || (end && date > end)) {
      throw new BadRequestException(
        `${subject} debe estar dentro de la vigencia del contrato (${contractRangeLabel(start, end)}).`,
      );
    }
  }

  private async assertSchedulableVehicles(
    wasteRequest: WasteRequest,
    vehicles: { vehicleId: string; pickupDate: string }[],
  ): Promise<void> {
    const organizationId = wasteRequest.organizationId;
    const today = this.todayIso();
    for (const [index, vehicle] of vehicles.entries()) {
      await atVehiclePosition(index, vehicles.length, () => {
        if (vehicle.pickupDate < today) {
          throw new BadRequestException(
            'La fecha de recolección no puede ser anterior a hoy.',
          );
        }
        this.assertWithinContract(
          wasteRequest,
          vehicle.pickupDate,
          'La fecha de recolección',
        );
        return Promise.resolve();
      });
    }
    const vehicleIds = [
      ...new Set(vehicles.map((vehicle) => vehicle.vehicleId)),
    ];
    const rows = await this.prisma.vehicle.findMany({
      where: {
        id: { in: vehicleIds },
        organizationId,
        clientId: null,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (rows.length !== vehicleIds.length) {
      throw new BadRequestException(
        `Solo se pueden programar vehículos activos de ${await organizationName(this.prisma, organizationId)}.`,
      );
    }
  }

  private async scheduleBiogerVehicles(
    wasteRequest: WasteRequest,
    vehicles: ScheduleVehicle[],
    notificationEmail: string | null,
  ) {
    const organizationId = wasteRequest.organizationId;
    for (const [index, vehicle] of vehicles.entries()) {
      await atVehiclePosition(index, vehicles.length, async () => {
        const conflict = await this.vehicleAvailabilityService.findTimeConflict(
          organizationId,
          vehicle.vehicleId,
          vehicle.pickupDate,
          vehicle.pickupTime,
        );
        if (conflict) {
          throw new ConflictException(
            scheduledServiceTimeConflictMessage(
              conflict.label,
              conflict.pickupTime,
            ),
          );
        }
      });
    }
    const loads = await this.splitEstimatedLoad(
      wasteRequest,
      vehicles.map((vehicle) => vehicle.vehicleId),
    );
    const wasteTypeIds = [
      ...new Set(
        wasteRequest.items
          .map((item) => item.wasteTypeId)
          .filter((wasteTypeId): wasteTypeId is string => !!wasteTypeId),
      ),
    ];
    const services: { id: string }[] = [];
    const notifications: AssignmentNotificationSummary[] = [];
    try {
      for (const [index, vehicle] of vehicles.entries()) {
        const result = await atVehiclePosition(index, vehicles.length, () =>
          this.scheduledServicesService.scheduleAdHoc({
            organizationId,
            externalRequestId: wasteRequest.id,
            vehicleId: vehicle.vehicleId,
            clientId: wasteRequest.clientId,
            serviceDate: vehicle.pickupDate,
            pickupTime: vehicle.pickupTime,
            driverId: vehicle.driverId ?? null,
            driverName: vehicle.driverName.trim(),
            label: wasteRequest.folio,
            estimatedLoad: loads[index],
            notificationEmail,
            priority: 'MEDIA',
            wasteTypeIds,
          }),
        );
        services.push(result.service);
        notifications.push(result.notification);
      }
    } catch (error) {
      for (const service of services) {
        await this.scheduledServicesService
          .cancelRequestService(service.id, organizationId, wasteRequest.id)
          .catch(() => undefined);
      }
      throw error;
    }
    return {
      services,
      notification: notifications.reduce<AssignmentNotificationSummary>(
        (acc, summary) => ({
          notified: acc.notified + summary.notified,
          failed: acc.failed + summary.failed,
          skipped: [...acc.skipped, ...summary.skipped],
          recipients: [...acc.recipients, ...summary.recipients],
        }),
        { notified: 0, failed: 0, skipped: [], recipients: [] },
      ),
    };
  }

  private async splitEstimatedLoad(
    wasteRequest: WasteRequest,
    vehicleIds: string[],
  ): Promise<number[]> {
    const total = await this.resolveEstimatedLoad(
      wasteRequest.organizationId,
      wasteRequest,
      vehicleIds[0],
    );
    const rows = await this.prisma.vehicle.findMany({
      where: { id: { in: vehicleIds } },
      select: {
        id: true,
        capacityKg: true,
        axleConfiguration: { select: { pesoMaximoKg: true } },
      },
    });
    const weighingEnabled = await isModuleEnabled(
      this.prisma,
      wasteRequest.organizationId,
      'WEIGHING',
    );
    const capacityOf = new Map(
      rows.map((row) => [
        row.id,
        vehicleCapacityKg(
          {
            capacityKg: row.capacityKg ? Number(row.capacityKg) : null,
            axleConfiguration: {
              pesoMaximoKg: row.axleConfiguration?.pesoMaximoKg
                ? Number(row.axleConfiguration.pesoMaximoKg)
                : null,
            },
          },
          weighingEnabled,
        ),
      ]),
    );
    const capacities = vehicleIds.map((id) => capacityOf.get(id) ?? null);
    const round = (value: number) => Math.round(value * 100) / 100;
    if (capacities.some((capacity) => !capacity)) {
      return vehicleIds.map(() => round(total / vehicleIds.length));
    }
    const sum = capacities.reduce<number>(
      (acc, value) => acc + (value ?? 0),
      0,
    );
    return capacities.map((capacity) => round((total * (capacity ?? 0)) / sum));
  }

  async listVehicleAvailability(
    id: string,
    organizationId: string,
    date: string,
    pickupTime?: string,
    serviceId?: string,
  ): Promise<VehicleAvailabilitySummary[]> {
    const wasteRequest = await this.findOne(id, organizationId);
    const vehicles = await this.prisma.vehicle.findMany({
      where: {
        organizationId,
        clientId: null,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    return Promise.all(
      vehicles.map(async (vehicle) => {
        const availability =
          await this.vehicleAvailabilityService.checkAvailability({
            organizationId,
            vehicleId: vehicle.id,
            date,
            estimatedNewLoad: await this.resolveEstimatedLoad(
              organizationId,
              wasteRequest,
              vehicle.id,
            ),
            excludeRequestId: id,
            excludeServiceId: serviceId,
            pickupTime,
          });
        return {
          vehicleId: availability.vehicleId,
          maxCapacity: availability.maxCapacity,
          maxCapacityUnit: availability.maxCapacityUnit,
          scheduledLoad: availability.scheduledLoad,
          estimatedNewLoad: availability.estimatedNewLoad,
          remainingCapacity: availability.remainingCapacity,
          hasCapacity: availability.hasCapacity,
          servicesCount: availability.existingServices.length,
          timeConflict: availability.timeConflict,
        };
      }),
    );
  }

  async checkVehicleAvailability(
    id: string,
    organizationId: string,
    vehicleId: string,
    date: string,
    pickupTime?: string,
    serviceId?: string,
  ): Promise<VehicleAvailability> {
    const wasteRequest = await this.findOne(id, organizationId);
    const estimatedNewLoad = await this.resolveEstimatedLoad(
      organizationId,
      wasteRequest,
      vehicleId,
    );

    return this.vehicleAvailabilityService.checkAvailability({
      organizationId,
      vehicleId,
      date,
      estimatedNewLoad,
      excludeRequestId: id,
      excludeServiceId: serviceId,
      pickupTime,
    });
  }

  async closeManually(
    id: string,
    organizationId: string,
    reason: string,
    actorUserId: string | null,
    idempotencyKey?: string,
  ) {
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      throw new BadRequestException(
        'Indica el motivo del cierre (mínimo 5 caracteres).',
      );
    }
    const wasteRequest = await this.findOne(id, organizationId);
    if (!isOrderInProgress(wasteRequest)) {
      throw new BadRequestException(
        'Solo se pueden cerrar solicitudes programadas o en ejecución.',
      );
    }
    const busy = findBusyService(wasteRequest.services);
    if (busy) {
      throw new ConflictException(
        `No se puede cerrar la solicitud: el vehículo ${
          busy.vehiclePlate ?? busy.serviceNumber ?? busy.id
        } está en curso o en báscula. Espera a que termine o cancélalo.`,
      );
    }

    const next = await this.nextStatus(wasteRequest, {
      action: 'CLOSE',
      actorUserId,
      endpointPermission: 'wasteRequest:update',
    });
    const updated = await this.wasteRequestRepository.updateStatus(id, {
      status: next.to,
      transition: next.record,
      expectedStatus: wasteRequest.status,
      idempotencyKey,
      statusReason: trimmed,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
      pendienteDeProgramacion: false,
    });

    const cancellable = wasteRequest.services.filter(
      (service) =>
        service.status === 'PROGRAMADO' || service.status === 'CONFIRMADO',
    );
    for (const service of cancellable) {
      try {
        await this.scheduledServicesService.cancelRequestService(
          service.id,
          organizationId,
          wasteRequest.id,
        );
      } catch (error) {
        this.logger.error(
          `No se pudo cancelar el vehículo ${service.id} al cerrar ${wasteRequest.folio}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
    return updated;
  }

  async changeStatus(
    id: string,
    organizationId: string,
    dto: UpdateWasteRequestStatus,
    actorUserId: string | null,
    idempotencyKey?: string,
    forcedAction?: string,
  ) {
    const key = normalizeIdempotencyKey(idempotencyKey);
    if (key) {
      const replay = await this.replayStatusChange(id, organizationId, key);
      if (replay) return replay;
    }
    try {
      return await this.changeStatusOnce(
        id,
        organizationId,
        dto,
        actorUserId,
        key,
        forcedAction,
      );
    } catch (error) {
      if (key && error instanceof ConflictException) {
        const replay = await this.replayStatusChange(id, organizationId, key);
        if (replay) return replay;
      }
      throw error;
    }
  }

  async statusHistory(id: string, organizationId: string) {
    const wasteRequest = await this.findOne(id, organizationId);
    return this.transitions.history(organizationId, wasteRequest.id);
  }

  workflowStages(organizationId: string): Promise<OrderWorkflowStages> {
    return this.transitions.stages(organizationId);
  }

  async workflowView(
    id: string,
    organizationId: string,
    actorUserId: string | null,
  ): Promise<OrderWorkflowView> {
    const wasteRequest = await this.findOne(id, organizationId);
    return this.transitions.view({
      organizationId,
      orderId: wasteRequest.id,
      workflowVersionId: wasteRequest.workflowVersionId,
      status: wasteRequest.status,
      actorUserId,
      snapshot: wasteRequest,
    });
  }

  async applyAction(
    id: string,
    organizationId: string,
    dto: ApplyOrderTransition,
    actorUserId: string | null,
    idempotencyKey?: string,
  ) {
    if (isDedicatedOrderAction(dto.action)) {
      throw new BadRequestException(
        `La acción ${dto.action} tiene su propio endpoint y no se ejecuta aquí.`,
      );
    }
    const key = normalizeIdempotencyKey(idempotencyKey);
    if (key) {
      const replay = await this.replayStatusChange(id, organizationId, key);
      if (replay) return replay;
    }
    const wasteRequest = await this.findOne(id, organizationId);
    const next = await this.nextStatus(wasteRequest, {
      action: dto.action,
      actorUserId,
      endpointPermission: 'wasteRequest:update',
    });
    return this.changeStatus(
      id,
      organizationId,
      { status: next.to, ...(dto.reason ? { reason: dto.reason } : {}) },
      actorUserId,
      key,
      dto.action,
    );
  }

  private async replayStatusChange(
    id: string,
    organizationId: string,
    idempotencyKey: string,
  ) {
    const previous = await this.prisma.orderStatusChange.findFirst({
      where: { orderId: id, organizationId, idempotencyKey },
      select: { id: true },
    });
    return previous ? this.findOne(id, organizationId) : null;
  }

  private async changeStatusOnce(
    id: string,
    organizationId: string,
    dto: UpdateWasteRequestStatus,
    actorUserId: string | null,
    idempotencyKey: string | undefined,
    forcedAction?: string,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    const option = await this.transitions.manualOption({
      ...wasteRequest,
      ...(forcedAction ? { action: forcedAction } : { to: dto.status }),
      snapshot: wasteRequest,
    });
    if (option.action === 'CLOSE' && isOrderInProgress(wasteRequest)) {
      return this.closeManually(
        id,
        organizationId,
        dto.reason ?? '',
        actorUserId,
        idempotencyKey,
      );
    }

    if (option.requiresReason && !dto.reason?.trim()) {
      throw new BadRequestException(
        'Debe indicar un motivo para cambiar el estado de la solicitud.',
      );
    }

    const next = await this.nextStatus(wasteRequest, {
      ...(forcedAction ? { action: forcedAction } : { to: dto.status }),
      actorUserId,
      endpointPermission: 'wasteRequest:update',
    });
    if (next.to !== dto.status) {
      throw new BadRequestException(
        `Transición de estado no permitida: ${wasteRequest.status} → ${dto.status}.`,
      );
    }
    const approvingOverdueCartera =
      (next.category === 'QUOTING' || next.category === 'SCHEDULED') &&
      wasteRequest.carteraHasOverdue === true;
    const updated = await this.wasteRequestRepository.updateStatus(id, {
      status: next.to,
      transition: next.record,
      expectedStatus: wasteRequest.status,
      idempotencyKey,
      statusReason: dto.reason?.trim() || null,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
      ...(approvingOverdueCartera ? { carteraOverdueApproved: true } : {}),
      ...(next.category === 'SCHEDULED'
        ? { pendienteDeProgramacion: true }
        : {}),
      ...(next.action === 'BACK_TO_QUOTE' || next.action === 'REOPEN'
        ? { pendienteDeProgramacion: false }
        : {}),
    });

    return updated;
  }

  async previewQuote(
    id: string,
    organizationId: string,
    dto: GenerateQuote,
    actorUserId: string | null,
  ): Promise<QuotePreviewDocument[]> {
    const prepared = await this.prepareQuote(
      id,
      organizationId,
      dto,
      actorUserId,
    );
    return this.quoteDocumentGeneration.buildPreview(prepared.input);
  }

  async generateQuote(
    id: string,
    organizationId: string,
    dto: GenerateQuote,
    actorUserId: string | null,
  ) {
    const {
      pricing,
      quotedValue,
      vatRate,
      vatValue,
      observations,
      client,
      catalogs,
      contract,
      input,
      needsPortalInvite,
      wasteRequest,
    } = await this.prepareQuote(id, organizationId, dto, actorUserId);
    const next = await this.nextStatus(wasteRequest, {
      action: 'QUOTE_SEND',
      actorUserId,
      endpointPermission: 'wasteRequest:update',
      facts: { 'tarifas-completas': true, 'correo-portal': true },
    });
    const generatedDocuments =
      await this.quoteDocumentGeneration.generate(input);
    if (needsPortalInvite && this.clientPortalProvisioning) {
      try {
        await this.clientPortalProvisioning.ensureAccountAndInvite(
          organizationId,
          client.id,
          client.email as string,
          client.name,
          'QUOTATION',
        );
      } catch (error) {
        await this.quoteDocumentGeneration.discard(generatedDocuments);
        throw error;
      }
    }

    let updated: WasteRequest;
    try {
      updated = await this.wasteRequestRepository.applyQuote(
        id,
        pricing.update,
        {
          status: next.to,
          transition: next.record,
          expectedStatus: wasteRequest.status,
          statusReason: null,
          statusChangedAt: new Date(),
          statusChangedBy: actorUserId,
          quotedValue,
          quoteVatRate: vatRate,
          quoteVatValue: vatValue,
          quoteObservations: observations,
          quoteRespondedAt: null,
        },
        {
          startDate: contract.startDate,
          endDate: contract.endDate,
          durationMonths: contract.durationMonths,
          vehicles: contract.vehicles?.length ? contract.vehicles : null,
        },
      );
    } catch (error) {
      await this.quoteDocumentGeneration.discard(generatedDocuments);
      throw error;
    }

    await this.quoteDocumentGeneration.discardSuperseded(
      id,
      generatedDocuments.map((document) => document.id),
    );
    await this.saveLegalRepresentative(client, dto.contract);

    try {
      const approvalDocuments = catalogs.approvalDocument
        .map((p) => ({
          label: p.name,
          url: typeof p.attributes?.url === 'string' ? p.attributes.url : null,
        }))
        .filter((d): d is { label: string; url: string } => !!d.url);
      const creditStudy =
        updated.paymentTerms === 'CREDITO' && client.creditStudyStatus
          ? {
              status: client.creditStudyStatus,
              creditLimit: client.creditLimit,
              reason: client.creditStudyReason,
            }
          : null;
      await this.notificationsService.notifyQuotationReady(
        organizationId,
        updated,
        approvalDocuments,
        creditStudy,
        buildQuoteBreakdown(updated, catalogs),
      );
    } catch {
      void 0;
    }

    return updated;
  }

  private async prepareQuote(
    id: string,
    organizationId: string,
    dto: GenerateQuote,
    actorUserId: string | null,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (!(await this.transitions.offers(wasteRequest, 'QUOTE_SEND'))) {
      throw new BadRequestException(
        'Solo aplica a solicitudes pendientes de cotización.',
      );
    }
    const portalAccounts = await this.prisma.clientPortalAccount.count({
      where: { organizationId, clientId: wasteRequest.clientId },
    });
    if (wasteRequest.requiresTransport && wasteRequest.tripsCount === null) {
      throw new UnprocessableEntityException(
        'No se puede cotizar: falta la configuración de ejes del vehículo. Edita la solicitud y elígela.',
      );
    }

    const pricing = await this.resolveQuotePricing(
      organizationId,
      wasteRequest,
      dto,
      actorUserId,
    );
    const observations = dto.observations?.trim() || null;
    const quotedValue = roundMoney(dto.value);
    const vatRate = dto.vatRate ?? null;
    const vatValue =
      vatRate !== null ? quoteVatValue(quotedValue, vatRate) : null;
    if (
      pricing.total !== null &&
      quotedValue !== pricing.total &&
      !observations
    ) {
      throw new BadRequestException(
        'Indica en las observaciones el motivo del ajuste al total cotizado.',
      );
    }

    const [client, catalogs] = await Promise.all([
      this.requireClient(organizationId, wasteRequest.clientId),
      this.catalogsService.forOrganization(organizationId),
    ]);
    const needsPortalInvite = portalAccounts === 0;
    if (needsPortalInvite && !client.email?.trim()) {
      throw new UnprocessableEntityException(
        'El cliente no tiene correo de inicio de sesión para el portal; agrégalo en el cliente antes de cotizar.',
      );
    }
    const contract = await this.resolveQuoteContract(
      wasteRequest,
      dto.contract,
    );
    const projected = this.projectQuote(
      wasteRequest,
      pricing.update,
      quotedValue,
      { rate: vatRate, value: vatValue },
      observations,
    );
    await this.assertQuoteTariffsComplete(projected);
    const input: QuoteDocumentGenerationInput = {
      wasteRequest: projected,
      client,
      breakdown: buildQuoteBreakdown(projected, catalogs),
      contract,
      billingUnitNames: await this.billingUnitNames(projected, catalogs),
    };
    return {
      pricing,
      quotedValue,
      vatRate,
      vatValue,
      observations,
      client,
      catalogs,
      contract,
      input,
      needsPortalInvite,
      wasteRequest,
    };
  }

  private async assertQuoteTariffsComplete(
    wasteRequest: WasteRequest,
  ): Promise<void> {
    const today = bogotaTodayDate();
    const residuoIds = [
      ...new Set(
        wasteRequest.items
          .map((item) => item.tarifaResiduoId)
          .filter((id): id is string => !!id),
      ),
    ];
    const [residuos, vehiculos] = await Promise.all([
      residuoIds.length === 0
        ? []
        : this.prisma.tariff.findMany({
            where: { id: { in: residuoIds }, basis: 'ITEM_UNIT' },
            select: {
              id: true,
              status: true,
              expiresAt: true,
              deletedAt: true,
            },
          }),
      wasteRequest.tarifaVehiculoId
        ? this.prisma.tariff.findMany({
            where: { id: wasteRequest.tarifaVehiculoId, basis: 'VEHICLE_TYPE' },
            select: {
              id: true,
              status: true,
              expiresAt: true,
              deletedAt: true,
            },
          })
        : [],
    ]);
    const isAvailable = (tariff: {
      status: string;
      expiresAt: Date | null;
      deletedAt: Date | null;
    }) =>
      tariff.deletedAt === null &&
      tariff.status === 'ACTIVA' &&
      !isTariffExpired(tariff.expiresAt, today);
    const unavailable = (
      ids: string[],
      rows: (typeof residuos)[number][],
    ): Set<string> =>
      new Set(
        ids.filter((id) => {
          const row = rows.find((tariff) => tariff.id === id);
          return !row || !isAvailable(row);
        }),
      );

    const { pendientes } = validateTariffGeneration(wasteRequest, {
      mode: 'quote',
      unavailableTarifaResiduoIds: unavailable(residuoIds, residuos),
      unavailableTarifaVehiculoIds: unavailable(
        wasteRequest.tarifaVehiculoId ? [wasteRequest.tarifaVehiculoId] : [],
        vehiculos,
      ),
    });
    if (pendientes.length === 0) return;
    throw new UnprocessableEntityException(
      `No se puede cotizar: ${pendientes
        .map((p) => p.message.replace(/\.$/, ''))
        .join('; ')}.`,
    );
  }

  private projectQuote(
    wasteRequest: WasteRequest,
    pricing: WasteRequestQuotePricing,
    quotedValue: number,
    vat: { rate: number | null; value: number | null },
    observations: string | null,
  ): WasteRequest {
    const edits = new Map(pricing.items.map((item) => [item.id, item]));
    return {
      ...wasteRequest,
      items: wasteRequest.items.map((item) => {
        const edit = edits.get(item.id);
        return edit
          ? {
              ...item,
              tariffValue: edit.tariffValue,
              lineValue: edit.lineValue,
            }
          : item;
      }),
      ...(pricing.vehicleTariffValue !== undefined
        ? {
            vehicleTariffValue: pricing.vehicleTariffValue,
            transportValue: pricing.transportValue ?? null,
          }
        : {}),
      quotedValue,
      quoteVatRate: vat.rate,
      quoteVatValue: vat.value,
      quoteObservations: observations,
    };
  }

  private async billingUnitNames(
    wasteRequest: WasteRequest,
    catalogs: WasteRequestCatalogs,
  ): Promise<(string | null)[]> {
    const tariffIds = wasteRequest.items
      .map((item) => item.tarifaResiduoId)
      .filter((tariffId): tariffId is string => !!tariffId);
    const tariffs =
      tariffIds.length === 0
        ? []
        : await this.prisma.tariff.findMany({
            where: { id: { in: tariffIds }, basis: 'ITEM_UNIT' },
            select: { id: true, measurementUnitId: true },
          });
    return wasteRequest.items.map((item) => {
      const unitId = tariffs.find(
        (tariff) => tariff.id === item.tarifaResiduoId,
      )?.measurementUnitId;
      return (
        catalogs.measurementUnit.find((unit) => unit.id === unitId)?.name ??
        null
      );
    });
  }

  private async saveLegalRepresentative(
    client: Client,
    contract: Pick<
      GenerateQuote['contract'],
      | 'legalRepresentative'
      | 'legalRepresentativeDocument'
      | 'legalRepresentativeDocumentPlace'
    >,
  ): Promise<void> {
    const changed =
      client.legalRepresentative !== contract.legalRepresentative ||
      client.legalRepresentativeDocument !==
        contract.legalRepresentativeDocument ||
      client.legalRepresentativeDocumentPlace !==
        contract.legalRepresentativeDocumentPlace;
    if (!changed) return;
    try {
      await this.clientRepository.update(client.id, {
        legalRepresentative: contract.legalRepresentative,
        legalRepresentativeDocument: contract.legalRepresentativeDocument,
        legalRepresentativeDocumentPlace:
          contract.legalRepresentativeDocumentPlace,
      });
    } catch (error) {
      this.logger.warn(
        `No se pudo guardar el representante legal del cliente ${client.id}: ${String(error)}`,
      );
    }
  }

  private async resolveQuotePricing(
    organizationId: string,
    wasteRequest: WasteRequest,
    dto: GenerateQuote,
    actorUserId: string | null,
  ): Promise<{ update: WasteRequestQuotePricing; total: number | null }> {
    const edits = new Map<string, number>();
    for (const edit of dto.items ?? []) {
      const item = wasteRequest.items.find((i) => i.id === edit.itemId);
      if (!item || !item.tarifaResiduoId) {
        throw new BadRequestException(
          'Uno de los residuos de la cotización no es válido o no tiene tarifa.',
        );
      }
      edits.set(item.id, roundMoney(edit.tariffValue));
    }
    if (
      dto.vehicleTariffValue !== undefined &&
      !wasteRequest.tarifaVehiculoId
    ) {
      throw new BadRequestException(
        'La solicitud no tiene tarifa de transporte para negociar.',
      );
    }

    const nextVehicleValue =
      dto.vehicleTariffValue !== undefined
        ? roundMoney(dto.vehicleTariffValue)
        : wasteRequest.vehicleTariffValue;
    const changesItems = wasteRequest.items.some(
      (item) => edits.has(item.id) && edits.get(item.id) !== item.tariffValue,
    );
    const changesVehicle = nextVehicleValue !== wasteRequest.vehicleTariffValue;
    if (
      (changesItems || changesVehicle) &&
      !(await this.memberHasPermission(
        organizationId,
        actorUserId,
        'wasteRequest:negotiateTariff',
      ))
    ) {
      throw new ForbiddenException(
        'No tienes permiso para negociar tarifas en la cotización.',
      );
    }

    const valueByTariff = new Map<string, number>();
    const items: WasteRequestQuotePricing['items'] = [];
    let disposal = 0;
    let priced = 0;
    for (const item of wasteRequest.items) {
      const value = edits.get(item.id) ?? item.tariffValue;
      if (item.tarifaResiduoId && value !== null) {
        const previous = valueByTariff.get(item.tarifaResiduoId);
        if (previous !== undefined && previous !== value) {
          throw new BadRequestException(
            'Una misma tarifa de residuo no puede tener valores negociados distintos en la cotización.',
          );
        }
        valueByTariff.set(item.tarifaResiduoId, value);
      }
      let lineValue = item.lineValue;
      if (edits.has(item.id) && value !== null && item.tarifaResiduoId) {
        const tariff = await this.prisma.tariff.findUnique({
          where: { id: item.tarifaResiduoId, basis: 'ITEM_UNIT' },
          select: { measurementUnitId: true, name: true },
        });
        const converted = await this.convertToTariffUnit(
          Number(item.approximateQuantity),
          item.measurementUnitId,
          tariff?.measurementUnitId ?? item.measurementUnitId,
          tariff?.name ?? '',
        );
        lineValue = roundMoney(converted * value);
        items.push({ id: item.id, tariffValue: value, lineValue });
      }
      if (lineValue !== null) {
        disposal += lineValue;
        priced += 1;
      }
    }

    const transportValue =
      nextVehicleValue !== null && wasteRequest.tripsCount !== null
        ? roundMoney(wasteRequest.tripsCount * nextVehicleValue)
        : wasteRequest.transportValue;
    const total =
      priced === 0 && transportValue === null
        ? null
        : roundMoney(disposal + (transportValue ?? 0));

    return {
      update: {
        items,
        ...(dto.vehicleTariffValue !== undefined && nextVehicleValue !== null
          ? { vehicleTariffValue: nextVehicleValue, transportValue }
          : {}),
      },
      total,
    };
  }

  private async memberHasPermission(
    organizationId: string,
    userId: string | null,
    permission: string,
  ): Promise<boolean> {
    if (!userId) return false;
    const member = await this.prisma.member.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!member) return false;
    const customRoles = await this.prisma.organizationRole.findMany({
      where: { organizationId },
    });
    const effectiveRoles = await getEffectiveRoles(
      this.prisma,
      organizationId,
      customRoles,
    );
    return resolveGrantedPermissions(effectiveRoles, member.role).has(
      permission,
    );
  }

  private negotiatedClientTariffs(
    wasteRequest: WasteRequest,
  ): NegotiatedClientTariffs {
    const residuos = new Map<string, number | null>();
    for (const item of wasteRequest.items) {
      if (!item.tarifaResiduoId || item.tariffValue === null) continue;
      residuos.set(
        item.tarifaResiduoId,
        item.listTariffValue !== null &&
          item.tariffValue === item.listTariffValue
          ? null
          : item.tariffValue,
      );
    }
    const vehiculo =
      wasteRequest.tarifaVehiculoId && wasteRequest.vehicleTariffValue !== null
        ? {
            tarifaVehiculoId: wasteRequest.tarifaVehiculoId,
            negotiatedValue:
              wasteRequest.listVehicleTariffValue !== null &&
              wasteRequest.vehicleTariffValue ===
                wasteRequest.listVehicleTariffValue
                ? null
                : wasteRequest.vehicleTariffValue,
          }
        : null;
    return {
      clientId: wasteRequest.clientId,
      residuos: [...residuos].map(([tarifaResiduoId, negotiatedValue]) => ({
        tarifaResiduoId,
        negotiatedValue,
      })),
      vehiculo,
    };
  }

  private async recordNegotiatedTariffs(
    wasteRequest: WasteRequest,
    tariffs: NegotiatedClientTariffs,
    actorUserId: string | null,
  ) {
    const changes = [
      ...tariffs.residuos.map((r) => ({
        entityType: 'ClienteTarifaResiduo',
        tarifaId: r.tarifaResiduoId,
        negotiatedValue: r.negotiatedValue,
      })),
      ...(tariffs.vehiculo
        ? [
            {
              entityType: 'ClienteTarifaVehiculo',
              tarifaId: tariffs.vehiculo.tarifaVehiculoId,
              negotiatedValue: tariffs.vehiculo.negotiatedValue,
            },
          ]
        : []),
    ];
    for (const change of changes) {
      await this.auditLogService
        .record({
          action: 'clientTariff.negotiatedFromQuote',
          entityType: change.entityType,
          entityId: change.tarifaId,
          organizationId: wasteRequest.organizationId,
          actorUserId,
          requestId: null,
          ipAddress: null,
          userAgent: null,
          metadata: {
            body: {
              clientId: tariffs.clientId,
              wasteRequestId: wasteRequest.id,
              folio: wasteRequest.folio,
              negotiatedValue: change.negotiatedValue,
            },
          },
        })
        .catch(() => undefined);
    }
  }

  private async registerClientTariffGeneration(
    wasteRequest: WasteRequest,
    actorUserId: string | null,
  ): Promise<void> {
    try {
      await this.clientTariffGeneration.registerFromAcceptance(
        wasteRequest,
        actorUserId,
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo registrar la generación de tarifas de la solicitud ${wasteRequest.id}: ${String(error)}`,
      );
    }
  }

  async decideCartera(
    id: string,
    organizationId: string,
    dto: CarteraDecision,
    actorUserId: string | null,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (!(await this.transitions.offers(wasteRequest, 'CREDIT_APPROVE'))) {
      throw new BadRequestException('Solo aplica a solicitudes bloqueadas.');
    }
    if (wasteRequest.carteraHasOverdue !== true) {
      throw new BadRequestException(
        'Esta acción solo aplica a solicitudes bloqueadas por cartera pendiente.',
      );
    }

    const approved = dto.decision === 'APROBAR';
    const next = await this.nextStatus(wasteRequest, {
      action: approved ? 'CREDIT_APPROVE' : 'REJECT',
      actorUserId,
      endpointPermission: 'wasteRequest:decideCartera',
    });
    return this.wasteRequestRepository.updateStatus(id, {
      status: next.to,
      transition: next.record,
      expectedStatus: wasteRequest.status,
      statusReason: dto.reason.trim(),
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
      ...(approved ? { carteraOverdueApproved: true } : {}),
      ...(next.category === 'SCHEDULED'
        ? { pendienteDeProgramacion: true }
        : {}),
    });
  }

  async assignMember(
    id: string,
    organizationId: string,
    dto: AssignWasteRequestMember,
  ) {
    await this.findOne(id, organizationId);

    if (dto.assignedMemberId) {
      const member = await this.prisma.member.findUnique({
        where: { id: dto.assignedMemberId },
      });
      if (!member || member.organizationId !== organizationId) {
        throw new BadRequestException(
          'El miembro asignado no pertenece a esta organización.',
        );
      }

      const customRoles = await this.prisma.organizationRole.findMany({
        where: { organizationId },
      });
      const effectiveRoles = await getEffectiveRoles(
        this.prisma,
        organizationId,
        customRoles,
      );
      const granted = resolveGrantedPermissions(effectiveRoles, member.role);
      if (
        !granted.has('wasteRequest:assignMember') &&
        !granted.has('wasteRequest:read')
      ) {
        throw new BadRequestException(
          'El miembro asignado no tiene permisos para gestionar solicitudes.',
        );
      }
    }

    return this.wasteRequestRepository.updateStatus(id, {
      assignedMemberId: dto.assignedMemberId ?? null,
    });
  }

  async findAllForClientPortal(accounts: ClientPortalOwnership[]) {
    return this.progressService.withStoredProgress(
      await this.wasteRequestRepository.findForClientPortal(accounts),
    );
  }

  async findOneForClientPortalWithProgress(
    id: string,
    accounts: ClientPortalOwnership[],
  ) {
    return this.progressService.withProgress(
      await this.findOneForClientPortal(id, accounts),
    );
  }

  async findOneForClientPortal(id: string, accounts: ClientPortalOwnership[]) {
    const wasteRequest = await this.wasteRequestRepository.findById(id);
    const owns =
      wasteRequest &&
      accounts.some(
        (a) =>
          a.organizationId === wasteRequest.organizationId &&
          a.clientId === wasteRequest.clientId,
      );
    if (!wasteRequest || !owns) {
      throw new NotFoundException('Waste request not found');
    }
    return this.withDeliveryDetails(wasteRequest);
  }

  async respondAsClient(
    id: string,
    accounts: ClientPortalOwnership[],
    decision: ClientRespondWasteRequest['decision'],
    reason: string | null,
    actorUserId: string,
    delivery: ClientDeliveryWindowPlan | null = null,
  ) {
    const wasteRequest = await this.findOneForClientPortal(id, accounts);
    return this.applyClientDecision(
      wasteRequest,
      decision,
      reason,
      actorUserId,
      delivery,
    );
  }

  async applyClientDecision(
    wasteRequest: WasteRequest,
    decision: ClientRespondWasteRequest['decision'],
    reason: string | null,
    actorUserId: string | null,
    delivery: ClientDeliveryWindowPlan | null = null,
  ) {
    if (!(await this.transitions.offers(wasteRequest, 'CLIENT_ACCEPT'))) {
      throw new BadRequestException(
        'Solo se puede responder a una solicitud cotizada.',
      );
    }
    if (decision === 'RECHAZADA_CLIENTE' && !reason?.trim()) {
      throw new BadRequestException('Debe indicar un motivo de rechazo.');
    }
    const deliveryFields = delivery
      ? { deliveryPrincipalVehicleId: delivery.vehicles[0].vehicleId }
      : {};
    if (decision === 'ACEPTADA_CLIENTE') {
      if (!wasteRequest.requiresTransport) {
        if (!delivery) {
          throw new BadRequestException(
            'Indica la fecha, hora, vehículo y conductor de la entrega en planta.',
          );
        }
        await this.assertDeliveryWindows(
          wasteRequest,
          delivery.vehicles,
          'propose',
        );
      }
      const negotiated = this.negotiatedClientTariffs(wasteRequest);
      const next = await this.nextStatus(wasteRequest, {
        action: 'CLIENT_ACCEPT',
        actorUserId,
        endpointPermission: null,
        facts: { 'contrato-firmado': true },
      });
      if (next.category === 'BLOCKED') {
        const blocked = await this.wasteRequestRepository.acceptQuote(
          wasteRequest.id,
          {
            status: next.to,
            transition: next.record,
            expectedStatus: wasteRequest.status,
            carteraCheckFailed: false,
            statusReason:
              'Cliente nuevo: pendiente de validación y creación en Siesa.',
            statusChangedAt: new Date(),
            statusChangedBy: actorUserId,
            quoteRespondedAt: new Date(),
            ...deliveryFields,
          },
          negotiated,
        );
        await this.recordNegotiatedTariffs(blocked, negotiated, actorUserId);
        await this.registerClientTariffGeneration(blocked, actorUserId);
        if (!wasteRequest.requiresTransport && delivery) {
          await this.tryCreateRequestDeliveryProposal(
            blocked,
            delivery,
            actorUserId,
          );
        }
        try {
          await this.notificationsService.notifyNewClientBlocked(
            wasteRequest.organizationId,
            blocked,
          );
        } catch {
          void 0;
        }
        try {
          await this.notificationsService.notifyClientQuoteAccepted(
            wasteRequest.organizationId,
            blocked,
          );
        } catch {
          void 0;
        }
        return blocked;
      }

      const accepted = await this.wasteRequestRepository.acceptQuote(
        wasteRequest.id,
        {
          status: next.to,
          transition: next.record,
          expectedStatus: wasteRequest.status,
          pendienteDeProgramacion: next.category === 'SCHEDULED',
          statusReason: null,
          statusChangedAt: new Date(),
          statusChangedBy: actorUserId,
          quoteRespondedAt: new Date(),
          ...deliveryFields,
        },
        negotiated,
      );
      await this.recordNegotiatedTariffs(accepted, negotiated, actorUserId);
      await this.registerClientTariffGeneration(accepted, actorUserId);
      if (!wasteRequest.requiresTransport && delivery) {
        await this.tryCreateRequestDeliveryProposal(
          accepted,
          delivery,
          actorUserId,
        );
      }
      const finalRequest = accepted;
      try {
        await this.notificationsService.notifyClientQuoteAccepted(
          wasteRequest.organizationId,
          accepted,
        );
      } catch {
        void 0;
      }
      return finalRequest;
    }

    const next = await this.nextStatus(wasteRequest, {
      action: 'CLIENT_REJECT',
      actorUserId,
      endpointPermission: null,
    });
    const rejected = await this.wasteRequestRepository.updateStatus(
      wasteRequest.id,
      {
        status: next.to,
        transition: next.record,
        expectedStatus: wasteRequest.status,
        statusReason: reason?.trim() || null,
        statusChangedAt: new Date(),
        statusChangedBy: actorUserId,
        quoteRespondedAt: new Date(),
      },
    );

    try {
      await this.notificationsService.notifyClientRejection(
        wasteRequest.organizationId,
        rejected,
        reason?.trim() || 'Sin motivo indicado.',
      );
    } catch {
      void 0;
    }

    return rejected;
  }

  async getReportsSummary(
    organizationId: string,
  ): Promise<WasteRequestReportsSummary> {
    const [byStatus, byMember] = await Promise.all([
      this.prisma.order.groupBy({
        by: ['workflowVersionId', 'status'],
        where: { organizationId, deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.order.groupBy({
        by: ['assignedMemberId'],
        where: {
          organizationId,
          deletedAt: null,
          assignedMemberId: { not: null },
        },
        _count: { _all: true },
      }),
    ]);

    const statusCounts: Partial<Record<WasteRequestStatus, number>> = {};
    const categoryCounts: Partial<Record<WorkflowStateCategory, number>> = {};
    for (const row of byStatus) {
      const status = row.status as WasteRequestStatus;
      statusCounts[status] = (statusCounts[status] ?? 0) + row._count._all;
      const definition = await this.transitions.definitionFor(
        organizationId,
        row.workflowVersionId,
      );
      const category = findState(definition, row.status)?.category;
      if (category) {
        categoryCounts[category] =
          (categoryCounts[category] ?? 0) + row._count._all;
      }
    }
    const total = byStatus.reduce((sum, row) => sum + row._count._all, 0);
    const proposalsAccepted = categoryCounts.SCHEDULED ?? 0;
    const proposalsRejected = categoryCounts.CANCELLED ?? 0;
    const convertedToContract =
      proposalsAccepted + (categoryCounts.COMPLETED ?? 0);
    const proposalsSent =
      (categoryCounts.QUOTED ?? 0) + convertedToContract + proposalsRejected;

    const memberIds = byMember
      .map((row) => row.assignedMemberId)
      .filter((id): id is string => !!id);
    const members = memberIds.length
      ? await this.prisma.member.findMany({
          where: { id: { in: memberIds } },
          include: { user: { select: { id: true, name: true } } },
        })
      : [];
    const memberById = new Map(members.map((m) => [m.id, m]));

    return {
      total,
      byStatus: statusCounts,
      proposalsSent,
      proposalsAccepted,
      proposalsRejected,
      convertedToContract,
      conversionRate:
        proposalsSent > 0 ? convertedToContract / proposalsSent : 0,
      byMember: byMember
        .filter(
          (row): row is typeof row & { assignedMemberId: string } =>
            !!row.assignedMemberId,
        )
        .map((row) => ({
          memberId: row.assignedMemberId,
          memberName:
            memberById.get(row.assignedMemberId)?.user.name ?? 'Sin nombre',
          count: row._count._all,
        })),
    };
  }
}
