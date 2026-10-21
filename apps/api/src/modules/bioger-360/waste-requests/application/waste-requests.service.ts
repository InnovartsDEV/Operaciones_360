import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { WasteRequestStatus } from '@prisma/client';
import { parseDateOnly } from '../../../../common/date/parse-date-only';
import type { WasteRequest } from '../domain/entities/waste-request.entity';
import {
  documentNumberError,
  isRutRequired,
  RUT_DOCUMENT_CODE,
  RUT_REQUIRED_MESSAGE,
  WASTE_REQUEST_STATUS_TRANSITIONS,
  MeasurementUnitConversionError,
  convertQuantity,
  sumInUnit,
  resolveGrantedPermissions,
  type AssignWasteRequestMember,
  type CarteraDecision,
  type ClientRespondWasteRequest,
  type CreateWasteRequest,
  type GenerateQuote,
  type ScheduleWasteRequest,
  type UpdateWasteRequest,
  type UpdateWasteRequestStatus,
  type WasteRequestDisplayStatus,
  type PortalClientProfile,
  type VehicleAvailability,
  type VehicleAvailabilitySummary,
  type WasteRequestPrecheckResult,
  type WasteRequestReportsSummary,
  type WasteTypeCatalog,
} from '@repo/shared';
import { buildQuoteBreakdown } from '../domain/quote-breakdown';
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
  type WasteRequestItemToCreate,
  type WasteRequestRepositoryPort,
} from '../domain/ports/waste-request.repository.port';
import {
  WASTE_REQUEST_DOCUMENT_REPOSITORY,
  type WasteRequestDocumentRepositoryPort,
} from '../domain/ports/waste-request-document.repository.port';
import {
  CLIENT_PORTAL_PROVISIONING_PORT,
  type ClientPortalProvisioningPort,
} from '../domain/ports/client-portal-provisioning.port';
import { toCsv } from '../../../../common/csv/to-csv';
import { getEffectiveRoles } from '../../../../lib/role-permissions';
import {
  WasteRequestCatalogsService,
  type WasteRequestCatalogs,
} from './waste-request-catalogs.service';
import { WasteRequestDraftsService } from './waste-request-drafts.service';
import { WasteRequestNotificationsService } from './waste-request-notifications.service';
import { TarifasResiduoService } from '../../tariffs/application/tarifas-residuo.service';
import { TarifasVehiculoService } from '../../tariffs/application/tarifas-vehiculo.service';
import { TreatmentsService } from '../../treatments/application/treatments.service';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../clients/domain/ports/client.repository.port';
import { PrismaService } from '../../../prisma/prisma.service';
import { VehicleAvailabilityService } from '../../../route-scheduling/availability/application/vehicle-availability.service';
import { ScheduledServicesService } from '../../../route-scheduling/scheduled-services/application/scheduled-services.service';
import {
  EXCLUSIVE_DEMAND_PORT,
  type ExclusiveDemandPort,
} from '../../../route-scheduling/domain/ports/exclusive-demand.port';

const MAX_LIMIT = 500;
const DEFAULT_LIMIT = 20;
const EXPORT_LIMIT = 5000;

const CSV_HEADER = [
  'Folio',
  'Estado',
  'Canal',
  'Tipo de documento',
  'Número de documento',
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

const SYSTEM_OR_CLIENT_ONLY_STATUSES: WasteRequestStatus[] = [
  'PROGRAMADA',
  'COTIZADA',
];

const CARTERA_FROZEN_STATUSES: WasteRequestStatus[] = ['CERRADA', 'RECHAZADA'];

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
    @Inject(CLIENT_PORTAL_PROVISIONING_PORT)
    private readonly clientPortalProvisioning: ClientPortalProvisioningPort,
    private readonly catalogsService: WasteRequestCatalogsService,
    private readonly draftsService: WasteRequestDraftsService,
    private readonly notificationsService: WasteRequestNotificationsService,
    private readonly tarifasResiduoService: TarifasResiduoService,
    private readonly tarifasVehiculoService: TarifasVehiculoService,
    private readonly treatmentsService: TreatmentsService,
    private readonly prisma: PrismaService,
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
    private readonly vehicleAvailabilityService: VehicleAvailabilityService,
    private readonly scheduledServicesService: ScheduledServicesService,
    @Inject(EXCLUSIVE_DEMAND_PORT)
    private readonly exclusiveDemand: ExclusiveDemandPort,
  ) {}

  async findPortalClientProfile(
    organizationId: string,
    userId: string,
  ): Promise<PortalClientProfile | null> {
    const account = await this.prisma.clientPortalAccount.findFirst({
      where: { organizationId, userId, client: { deletedAt: null } },
      select: {
        client: {
          select: {
            name: true,
            documentNumber: true,
            email: true,
            phone: true,
          },
        },
      },
    });
    return account?.client ?? null;
  }

  async precheck(
    organizationId: string,
    documentNumber: string,
    channel: 'PUBLIC' | 'INTERNAL',
  ): Promise<WasteRequestPrecheckResult> {
    const [cartera, catalogs] = await Promise.all([
      this.carteraCheckPort.check(organizationId, documentNumber),
      this.catalogsService.forOrganization(organizationId),
    ]);
    const requiredDocumentCodes = this.resolveRequiredDocumentCodes(
      catalogs,
      cartera,
    );
    const [tariffs, vehicleTariffs, existingClient] = await Promise.all([
      this.tarifasResiduoService.findSelectable(
        organizationId,
        cartera.clientId,
      ),
      this.tarifasVehiculoService.findSelectable(
        organizationId,
        cartera.clientId,
      ),
      channel === 'INTERNAL' && cartera.clientId
        ? this.clientRepository.findById(cartera.clientId)
        : Promise.resolve(null),
    ]);
    return {
      isNewClient: !cartera.found,
      hasOverdue: cartera.hasOverdue,
      carteraCheckFailed: cartera.checkFailed,
      requiredDocumentCodes,
      tariffs,
      vehicleTariffs,
      existingClient: existingClient
        ? {
            name: existingClient.name,
            email: existingClient.email,
            phone: existingClient.phone,
          }
        : null,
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
    documentNumber: string,
  ): Promise<WasteTypeCatalog> {
    const cartera = await this.carteraCheckPort.check(
      organizationId,
      documentNumber,
    );
    const treatments = await this.treatmentsService.findByWasteType(
      organizationId,
      wasteTypeId,
    );
    const tariffs = await this.tarifasResiduoService.findSelectable(
      organizationId,
      cartera.clientId,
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
    channel: 'PUBLIC' | 'INTERNAL',
    dto: CreateWasteRequest,
    actorUserId: string | null = null,
  ) {
    const [cartera, catalogs, assignedMemberId] = await Promise.all([
      this.carteraCheckPort.check(organizationId, dto.requesterDocumentNumber),
      this.catalogsService.forOrganization(organizationId),
      this.resolveAutoAssignMemberId(organizationId, actorUserId),
    ]);
    this.assertRutRule(catalogs, dto);
    this.assertDocumentNumberRule(catalogs, dto);
    if (!cartera.found) {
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
      cartera,
      null,
      assignedMemberId,
    );
  }

  async submit(
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    draftId: string,
    dto: CreateWasteRequest,
    token?: string | null,
    actorUserId: string | null = null,
  ) {
    const draft = await this.draftsService.requireUsable(
      draftId,
      organizationId,
      channel,
      token,
    );

    const [cartera, catalogs, assignedMemberId] = await Promise.all([
      this.carteraCheckPort.check(organizationId, dto.requesterDocumentNumber),
      this.catalogsService.forOrganization(organizationId),
      this.resolveAutoAssignMemberId(organizationId, actorUserId),
    ]);
    this.assertRutRule(catalogs, dto);
    this.assertDocumentNumberRule(catalogs, dto);

    const required = new Set<string>(
      this.resolveRequiredDocumentCodes(catalogs, cartera),
    );
    if (dto.requesterRut?.trim()) {
      required.add(RUT_DOCUMENT_CODE);
    }
    if (required.size > 0) {
      const uploaded = await this.documentRepository.findByDraft(draft.id);
      const uploadedKinds = new Set(uploaded.map((d) => d.documentKind));
      const missing = [...required].filter((code) => !uploadedKinds.has(code));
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
    dto: UpdateWasteRequest,
    actorUserId: string,
  ): Promise<WasteRequest> {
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
    );

    const aggregate = await this.resolveAggregate(
      organizationId,
      existing.clientId,
      dto,
      items,
    );

    return this.wasteRequestRepository.update(id, {
      ...dto,
      items,
      ...aggregate,
    });
  }

  private async persist(
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    dto: CreateWasteRequest,
    cartera: CarteraCheckResult,
    draftId: string | null,
    assignedMemberId: string | null = null,
  ) {
    const status = this.resolveStatus(
      cartera.found,
      cartera.hasOverdue,
      cartera.checkFailed,
    );
    const items = await this.resolveItems(
      organizationId,
      cartera.clientId,
      dto.items,
    );

    const aggregate = await this.resolveAggregate(
      organizationId,
      cartera.clientId,
      dto,
      items,
    );

    const created = await this.wasteRequestRepository.create(organizationId, {
      ...dto,
      channel,
      status,
      statusReason: this.resolveCreationStatusReason(cartera),
      clientId: cartera.clientId,
      ...aggregate,
      items,
      carteraHasOverdue: cartera.found ? cartera.hasOverdue : null,
      carteraCheckFailed: cartera.checkFailed,
      carteraCheckedAt: new Date(),
      draftId,
      assignedMemberId,
    });

    if (status === 'BLOQUEADA') {
      let notification: Promise<void> | null = null;
      if (cartera.checkFailed) {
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
  ): Promise<WasteRequestItemToCreate[]> {
    return Promise.all(
      items.map(async (item) => {
        const treatmentId = await this.resolveTreatmentId(
          organizationId,
          item.wasteTypeId,
          item.treatmentId,
        );
        const [disposalSiteId, measurementUnitId] = await Promise.all([
          this.resolveDisposalSiteId(
            item.wasteTypeId,
            treatmentId,
            item.disposalSiteId,
          ),
          this.resolveMeasurementUnitId(
            organizationId,
            item.wasteTypeId,
            item.measurementUnitId,
          ),
        ]);
        const pricing = await this.resolveItemPricing(
          organizationId,
          clientId,
          item.wasteTypeId,
          treatmentId,
          item.tarifaResiduoId,
          item.approximateQuantity,
          measurementUnitId,
        );
        return {
          ...item,
          tarifaResiduoId: item.tarifaResiduoId ?? null,
          treatmentId,
          disposalSiteId,
          measurementUnitId,
          tariffValue: pricing.tariffValue,
          lineValue: pricing.lineValue,
        };
      }),
    );
  }

  private async resolveAggregate(
    organizationId: string,
    clientId: string | null,
    dto: CreateWasteRequest,
    items: WasteRequestItemToCreate[],
  ): Promise<{
    tariffValue: number | null;
    tripsCount: number | null;
    tarifaVehiculoId: string | null;
    vehicleTariffValue: number | null;
    transportValue: number | null;
  }> {
    let tripsCount: number | null = dto.manualTrips ?? null;
    if (tripsCount === null && dto.requiresTransport && dto.vehicleTypeId) {
      const capacity = await this.resolveVehicleTypeCapacity(dto.vehicleTypeId);
      if (!capacity || capacity.value <= 0) {
        throw new BadRequestException(
          'El tipo de vehículo seleccionado no tiene capacidad máxima configurada en Parámetros.',
        );
      }
      const totalQuantity = await this.sumQuantitiesInUnit(
        items.map((item) => ({
          quantity: item.approximateQuantity,
          measurementUnitId: item.measurementUnitId,
        })),
        capacity.unitId,
      );
      tripsCount = Math.ceil(totalQuantity / capacity.value);
    }

    const vehicleTariff = await this.resolveVehicleTariff(
      organizationId,
      clientId,
      dto,
    );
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
      tripsCount,
      tarifaVehiculoId: vehicleTariff?.id ?? null,
      vehicleTariffValue,
      transportValue,
    };
  }

  private async resolveVehicleTariff(
    organizationId: string,
    clientId: string | null,
    dto: CreateWasteRequest,
  ): Promise<{ id: string; value: number } | null> {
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
    return { id: tariff.id, value: roundMoney(tariff.value) };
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
  ): Promise<{ tariffValue: number | null; lineValue: number | null }> {
    if (!tarifaResiduoId) return { tariffValue: null, lineValue: null };
    if (!treatmentId) {
      throw new BadRequestException(
        'Seleccione un tratamiento para aplicar la tarifa de residuo.',
      );
    }
    const selectable = await this.tarifasResiduoService.findSelectable(
      organizationId,
      clientId,
      { wasteTypeId, tratamientoId: treatmentId },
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
    return {
      tariffValue: roundMoney(tariff.value),
      lineValue: roundMoney(converted * tariff.value),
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

  private async resolveVehicleTypeCapacity(
    vehicleTypeParameterId: string,
  ): Promise<{ value: number; unitId: string | null } | null> {
    const parameter = await this.prisma.parameter.findUnique({
      where: { id: vehicleTypeParameterId },
    });
    const attrs = parameter?.attributes as Record<string, unknown> | undefined;
    const raw = attrs?.capacidad_maxima;
    if (typeof raw !== 'number') return null;
    const unitId = attrs?.capacidadMaximaUnidadId;
    return {
      value: raw,
      unitId: typeof unitId === 'string' && unitId ? unitId : null,
    };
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
    const vehicle = await this.prisma.vehicle.findFirst({
      where: { id: vehicleId, organizationId },
      select: { vehicleTypeId: true },
    });
    if (!vehicle?.vehicleTypeId) return null;
    const capacity = await this.resolveVehicleTypeCapacity(
      vehicle.vehicleTypeId,
    );
    return capacity?.unitId ?? null;
  }

  private resolveStatus(
    found: boolean,
    hasOverdue: boolean,
    checkFailed: boolean,
  ): WasteRequestStatus {
    if (checkFailed || hasOverdue) return 'BLOQUEADA';
    return 'PENDIENTE';
  }

  private requiresNewClientDocuments(cartera: CarteraCheckResult): boolean {
    return !cartera.found;
  }

  private resolveRequiredDocumentCodes(
    catalogs: WasteRequestCatalogs,
    cartera: CarteraCheckResult,
  ): string[] {
    if (this.requiresNewClientDocuments(cartera)) {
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

  private async resolveDisposalSiteId(
    wasteTypeId: string,
    treatmentId: string | null,
    clientValue: string | null | undefined,
  ): Promise<string | null> {
    const link = treatmentId
      ? await this.prisma.tratamientoTipoResiduo.findUnique({
          where: {
            tratamientoId_wasteTypeId: {
              tratamientoId: treatmentId,
              wasteTypeId,
            },
          },
          select: { disposalSiteId: true },
        })
      : null;
    const derived = link?.disposalSiteId ?? null;
    if (clientValue && clientValue !== derived) {
      throw new BadRequestException(
        'La celda de disposición no corresponde al tipo de residuo seleccionado.',
      );
    }
    return derived;
  }

  private async resolveTreatmentId(
    organizationId: string,
    wasteTypeId: string,
    clientValue: string | null | undefined,
  ): Promise<string | null> {
    if (!clientValue) return null;
    const applicable = await this.treatmentsService.findByWasteType(
      organizationId,
      wasteTypeId,
    );
    if (!applicable.some((t) => t.id === clientValue)) {
      throw new BadRequestException(
        'El tratamiento seleccionado no aplica al tipo de residuo.',
      );
    }
    return clientValue;
  }

  private async resolveMeasurementUnitId(
    organizationId: string,
    wasteTypeId: string,
    clientValue: string,
  ): Promise<string> {
    const wasteType = await this.prisma.tipoResiduo.findFirst({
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
    status?: WasteRequestDisplayStatus,
    search?: string,
    limit?: number,
    offset?: number,
    clientId?: string,
    treatmentId?: string,
    wasteTypeId?: string,
    clientStatus?: WasteRequestClientStatus,
    assignedMemberId?: string,
  ) {
    const page = await this.wasteRequestRepository.findAll(organizationId, {
      status,
      search,
      clientId,
      treatmentId,
      wasteTypeId,
      clientStatus,
      assignedMemberId,
      limit: Math.min(limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: offset ?? 0,
    });
    return {
      ...page,
      items: await this.attachDocsPendientes(organizationId, page.items),
    };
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
    return { ...withDocsPendientes, statusChangedByName };
  }

  private async attachDocsPendientes(
    organizationId: string,
    requests: WasteRequest[],
  ): Promise<(WasteRequest & { docsPendientes: boolean })[]> {
    const newClientRequests = requests.filter((r) => r.clientId === null);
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
    status?: WasteRequestDisplayStatus,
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
      wr.items
        .map((i) => nameById(catalogs.wasteType, i.wasteTypeId))
        .join(', '),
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
    if (wasteRequest.status !== 'BLOQUEADA' || wasteRequest.clientId !== null) {
      throw new BadRequestException(
        'Solo aplica a solicitudes pendientes de validación de cliente.',
      );
    }
    const cartera = await this.carteraCheckPort.check(
      organizationId,
      wasteRequest.requesterDocumentNumber,
      { fresh: true },
    );

    if (
      wasteRequest.quoteRespondedAt &&
      cartera.found &&
      !cartera.hasOverdue &&
      !cartera.checkFailed
    ) {
      const scheduled = await this.wasteRequestRepository.updateStatus(id, {
        status: 'PROGRAMADA',
        pendienteDeProgramacion: true,
        clientId: cartera.clientId,
        carteraHasOverdue: false,
        carteraCheckFailed: false,
        carteraCheckedAt: new Date(),
        statusReason:
          source === 'siesa-sync'
            ? 'Cliente validado y creado en Siesa (sincronización automática).'
            : 'Cliente validado y creado en Siesa (revalidación manual).',
        statusChangedAt: new Date(),
        statusChangedBy: actorUserId,
      });

      if (scheduled.clientId) {
        try {
          await this.clientPortalProvisioning.ensureAccountAndInvite(
            organizationId,
            scheduled.clientId,
            scheduled.requesterEmail,
            scheduled.requesterName,
            'QUOTATION',
          );
        } catch {
          void 0;
        }
      }

      return scheduled;
    }

    const newStatus = this.resolveStatus(
      cartera.found,
      cartera.hasOverdue,
      cartera.checkFailed,
    );

    return this.wasteRequestRepository.updateStatus(id, {
      status: newStatus,
      clientId: cartera.clientId,
      carteraHasOverdue: cartera.found ? cartera.hasOverdue : null,
      carteraCheckFailed: cartera.checkFailed,
      carteraCheckedAt: new Date(),
      statusReason:
        newStatus === 'BLOQUEADA'
          ? `${this.resolveCreationStatusReason(cartera)} (revalidación ${source === 'siesa-sync' ? 'automática tras sincronización con Siesa' : 'manual'})`
          : `Cliente validado (revalidación ${source === 'siesa-sync' ? 'automática tras sincronización con Siesa' : 'manual'}).`,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
    });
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
    clientId: string | null,
  ): Promise<CarteraCheckResult | null> {
    if (!clientId) return null;
    const client = await this.clientRepository.findById(clientId);
    if (!client?.documentNumber) return null;
    return this.carteraCheckPort.check(organizationId, client.documentNumber, {
      fresh: true,
    });
  }

  private async refreshCarteraSnapshot(
    wasteRequest: WasteRequest,
  ): Promise<CarteraCheckResult | null> {
    const cartera = await this.resolveCartera(
      wasteRequest.organizationId,
      wasteRequest.clientId,
    );
    if (cartera && !CARTERA_FROZEN_STATUSES.includes(wasteRequest.status)) {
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
      wasteRequest.clientId === null ||
      CARTERA_FROZEN_STATUSES.includes(wasteRequest.status)
    ) {
      return wasteRequest;
    }
    const cartera = await this.refreshCarteraSnapshot(wasteRequest);
    if (!cartera) {
      return wasteRequest;
    }
    return this.findOne(id, organizationId);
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
    actorUserId: string | null,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (
      wasteRequest.status !== 'PROGRAMADA' ||
      !wasteRequest.pendienteDeProgramacion
    ) {
      throw new BadRequestException(
        'Solo aplica a solicitudes programadas pendientes de confirmación.',
      );
    }

    await this.refreshCarteraSnapshot(wasteRequest);

    const estimatedLoad = await this.resolveEstimatedLoad(
      organizationId,
      wasteRequest,
      dto.vehicleId,
    );
    const driverName = dto.driverName.trim();
    const { service: scheduledService, notification } =
      await this.scheduledServicesService.scheduleAdHoc({
        organizationId,
        externalRequestId: id,
        vehicleId: dto.vehicleId,
        clientId: wasteRequest.clientId,
        serviceDate: dto.pickupDate,
        pickupTime: dto.pickupTime,
        driverId: dto.driverId ?? null,
        driverName,
        label: wasteRequest.folio,
        estimatedLoad,
        notificationEmail: dto.notificationEmail ?? null,
        priority: 'MEDIA',
        wasteTypeIds: [
          ...new Set(
            wasteRequest.items
              .map((item) => item.wasteTypeId)
              .filter((wasteTypeId): wasteTypeId is string => !!wasteTypeId),
          ),
        ],
      });

    const updated = await this.wasteRequestRepository.updateStatus(id, {
      status: wasteRequest.status,
      statusReason: wasteRequest.statusReason,
      pendienteDeProgramacion: false,
      scheduledServiceId: scheduledService.id,
      scheduledVehicleId: dto.vehicleId,
      scheduledDriverName: driverName,
      scheduledPickupDate: parseDateOnly(dto.pickupDate),
      scheduledPickupTime: dto.pickupTime,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
    });

    return { wasteRequest: updated, notification };
  }

  async listVehicleAvailability(
    id: string,
    organizationId: string,
    date: string,
    pickupTime?: string,
  ): Promise<VehicleAvailabilitySummary[]> {
    const wasteRequest = await this.findOne(id, organizationId);
    const vehicles = await this.prisma.vehicle.findMany({
      where: { organizationId, isActive: true, deletedAt: null },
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
      pickupTime,
    });
  }

  async changeStatus(
    id: string,
    organizationId: string,
    dto: UpdateWasteRequestStatus,
    actorUserId: string | null,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    const allowed = WASTE_REQUEST_STATUS_TRANSITIONS[wasteRequest.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Transición de estado no permitida: ${wasteRequest.status} → ${dto.status}.`,
      );
    }
    if (SYSTEM_OR_CLIENT_ONLY_STATUSES.includes(dto.status)) {
      throw new BadRequestException(`${dto.status} no es un destino manual.`);
    }

    const leavingReview =
      wasteRequest.status === 'BLOQUEADA' ||
      dto.status === 'CERRADA' ||
      dto.status === 'RECHAZADA';
    if (leavingReview && !dto.reason?.trim()) {
      throw new BadRequestException(
        'Debe indicar un motivo al salir de bloqueada, rechazar o cerrar manualmente.',
      );
    }

    const approvingOverdueCarteraToQuote =
      dto.status === 'PENDIENTE_COTIZACION' &&
      wasteRequest.carteraHasOverdue === true;
    if (approvingOverdueCarteraToQuote && !dto.reason?.trim()) {
      throw new BadRequestException(
        'Debe indicar un motivo al aprobar la cotización de un cliente con cartera vencida en Siesa.',
      );
    }

    const updated = await this.wasteRequestRepository.updateStatus(id, {
      status: dto.status,
      statusReason: dto.reason?.trim() || null,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
      ...(approvingOverdueCarteraToQuote
        ? { carteraOverdueApproved: true }
        : {}),
    });

    return updated;
  }

  async generateQuote(
    id: string,
    organizationId: string,
    dto: GenerateQuote,
    actorUserId: string | null,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (wasteRequest.status !== 'PENDIENTE_COTIZACION') {
      throw new BadRequestException(
        'Solo aplica a solicitudes pendientes de cotización.',
      );
    }
    const documents = await this.documentRepository.findByWasteRequest(id);
    const hasQuoteDocument = documents.some(
      (doc) => doc.documentKind === 'COTIZACION',
    );
    if (!hasQuoteDocument) {
      throw new BadRequestException(
        'Debe adjuntar el documento de cotización antes de marcar la solicitud como cotizada.',
      );
    }

    const quoteToken = randomBytes(32).toString('base64url');
    const { quoteTokenTtlDays } =
      await this.notificationsService.getSettings(organizationId);
    const quoteTokenExpiresAt = new Date(
      Date.now() + quoteTokenTtlDays * 24 * 60 * 60 * 1000,
    );

    const updated = await this.wasteRequestRepository.updateStatus(id, {
      status: 'COTIZADA',
      statusReason: null,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
      quotedValue: dto.value,
      quoteObservations: dto.observations?.trim() || null,
      quoteToken,
      quoteTokenExpiresAt,
      quoteRespondedAt: null,
    });

    if (updated.clientId) {
      try {
        await this.clientPortalProvisioning.ensureAccountAndInvite(
          organizationId,
          updated.clientId,
          updated.requesterEmail,
          updated.requesterName,
          'QUOTATION',
        );
      } catch {
        void 0;
      }
    }

    try {
      const catalogs =
        await this.catalogsService.forOrganization(organizationId);
      const approvalDocuments = catalogs.approvalDocument
        .map((p) => ({
          label: p.name,
          url: typeof p.attributes?.url === 'string' ? p.attributes.url : null,
        }))
        .filter((d): d is { label: string; url: string } => !!d.url);
      const client = updated.clientId
        ? await this.clientRepository.findById(updated.clientId)
        : null;
      const creditStudy =
        updated.paymentTerms === 'CREDITO' && client?.creditStudyStatus
          ? {
              status: client.creditStudyStatus,
              creditLimit: client.creditLimit,
              reason: client.creditStudyReason,
            }
          : null;
      await this.notificationsService.notifyQuotationReady(
        organizationId,
        updated,
        quoteToken,
        approvalDocuments,
        creditStudy,
        buildQuoteBreakdown(updated, catalogs),
      );
    } catch {
      void 0;
    }

    return updated;
  }

  async decideCartera(
    id: string,
    organizationId: string,
    dto: CarteraDecision,
    actorUserId: string | null,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (wasteRequest.status !== 'BLOQUEADA') {
      throw new BadRequestException('Solo aplica a solicitudes bloqueadas.');
    }
    if (wasteRequest.carteraHasOverdue !== true) {
      throw new BadRequestException(
        'Esta acción solo aplica a solicitudes bloqueadas por cartera pendiente.',
      );
    }

    return this.wasteRequestRepository.updateStatus(id, {
      status: dto.decision === 'APROBAR' ? 'PENDIENTE_COTIZACION' : 'RECHAZADA',
      statusReason: dto.reason.trim(),
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
      ...(dto.decision === 'APROBAR' ? { carteraOverdueApproved: true } : {}),
    });
  }

  async assignMember(
    id: string,
    organizationId: string,
    dto: AssignWasteRequestMember,
    actorUserId: string | null,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);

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
      status: wasteRequest.status,
      statusReason: wasteRequest.statusReason,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
      assignedMemberId: dto.assignedMemberId ?? null,
    });
  }

  findAllForClientPortal(accounts: ClientPortalOwnership[]) {
    return this.wasteRequestRepository.findForClientPortal(accounts);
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
    return wasteRequest;
  }

  async respondAsClient(
    id: string,
    accounts: ClientPortalOwnership[],
    decision: ClientRespondWasteRequest['decision'],
    reason: string | null,
    actorUserId: string,
  ) {
    const wasteRequest = await this.findOneForClientPortal(id, accounts);
    return this.applyClientDecision(
      wasteRequest,
      decision,
      reason,
      actorUserId,
    );
  }

  /**
   * Transición COTIZADA -> PROGRAMADA/RECHAZADA compartida por el portal
   * autenticado (respondAsClient) y el enlace público de cotización
   * (PublicQuotesService), que no tiene un actorUserId real.
   */
  async applyClientDecision(
    wasteRequest: WasteRequest,
    decision: ClientRespondWasteRequest['decision'],
    reason: string | null,
    actorUserId: string | null,
  ) {
    if (wasteRequest.status !== 'COTIZADA') {
      throw new BadRequestException(
        'Solo se puede responder a una solicitud cotizada.',
      );
    }
    if (decision === 'RECHAZADA_CLIENTE' && !reason?.trim()) {
      throw new BadRequestException('Debe indicar un motivo de rechazo.');
    }
    if (decision === 'ACEPTADA_CLIENTE') {
      if (wasteRequest.clientId === null) {
        const blocked = await this.wasteRequestRepository.updateStatus(
          wasteRequest.id,
          {
            status: 'BLOQUEADA',
            carteraCheckFailed: false,
            statusReason:
              'Cliente nuevo: pendiente de validación y creación en Siesa.',
            statusChangedAt: new Date(),
            statusChangedBy: actorUserId,
            quoteRespondedAt: new Date(),
          },
        );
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

      const accepted = await this.wasteRequestRepository.updateStatus(
        wasteRequest.id,
        {
          status: 'PROGRAMADA',
          pendienteDeProgramacion: true,
          statusReason: null,
          statusChangedAt: new Date(),
          statusChangedBy: actorUserId,
          quoteRespondedAt: new Date(),
        },
      );
      try {
        await this.notificationsService.notifyClientQuoteAccepted(
          wasteRequest.organizationId,
          accepted,
        );
      } catch {
        void 0;
      }
      return accepted;
    }

    const rejected = await this.wasteRequestRepository.updateStatus(
      wasteRequest.id,
      {
        status: 'RECHAZADA',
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
      this.prisma.wasteRequest.groupBy({
        by: ['status'],
        where: { organizationId, deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.wasteRequest.groupBy({
        by: ['assignedMemberId'],
        where: {
          organizationId,
          deletedAt: null,
          assignedMemberId: { not: null },
        },
        _count: { _all: true },
      }),
    ]);

    const statusCounts = Object.fromEntries(
      byStatus.map((row) => [row.status, row._count._all]),
    ) as Partial<Record<WasteRequestStatus, number>>;
    const total = byStatus.reduce((sum, row) => sum + row._count._all, 0);
    const proposalsSent =
      (statusCounts.COTIZADA ?? 0) +
      (statusCounts.PROGRAMADA ?? 0) +
      (statusCounts.CERRADA ?? 0) +
      (statusCounts.RECHAZADA ?? 0);
    const convertedToContract =
      (statusCounts.PROGRAMADA ?? 0) + (statusCounts.CERRADA ?? 0);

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
      proposalsAccepted: statusCounts.PROGRAMADA ?? 0,
      proposalsRejected: statusCounts.RECHAZADA ?? 0,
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
