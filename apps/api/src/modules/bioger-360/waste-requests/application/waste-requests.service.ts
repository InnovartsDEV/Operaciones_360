import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { WasteRequestStatus } from '@prisma/client';
import {
  isRutRequired,
  RUT_DOCUMENT_CODE,
  RUT_REQUIRED_MESSAGE,
  WASTE_REQUEST_STATUS_TRANSITIONS,
  type ClientRespondWasteRequest,
  type CreateWasteRequest,
  type UpdateWasteRequestStatus,
  type WasteRequestPrecheckResult,
} from '@repo/shared';
import {
  CARTERA_CHECK_PORT,
  type CarteraCheckPort,
  type CarteraCheckResult,
} from '../domain/ports/cartera-check.port';
import {
  WASTE_REQUEST_REPOSITORY,
  type ClientPortalOwnership,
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
import { WasteRequestCatalogsService } from './waste-request-catalogs.service';
import { WasteRequestDraftsService } from './waste-request-drafts.service';
import { WasteRequestNotificationsService } from './waste-request-notifications.service';
import { TariffsService } from '../../tariffs/application/tariffs.service';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../clients/domain/ports/client.repository.port';

const MAX_LIMIT = 100;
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
  'Frecuencia de recolección',
  'Valor tarifa',
  'Fecha de solicitud',
];

// Statuses only the system or the client (never a staff manual pick) may
// assign — kept out of WASTE_REQUEST_STATUS_TRANSITIONS as a destination.
const SYSTEM_OR_CLIENT_ONLY_STATUSES: WasteRequestStatus[] = [
  'PENDIENTE_VALIDACION_CARTERA',
  'PENDIENTE_VALIDACION_CLIENTE',
  'ACEPTADA_CLIENTE',
  'RECHAZADA_CLIENTE',
];

@Injectable()
export class WasteRequestsService {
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
    private readonly tariffsService: TariffsService,
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
  ) {}

  async precheck(
    organizationId: string,
    documentNumber: string,
    channel: 'PUBLIC' | 'INTERNAL',
  ): Promise<WasteRequestPrecheckResult> {
    const cartera = await this.carteraCheckPort.check(
      organizationId,
      documentNumber,
    );
    const requiredDocumentCodes = cartera.found
      ? []
      : await this.catalogsService.requiredDocumentCodes(organizationId);
    // Existing client sees their assigned tarifas; a genuinely new client
    // (clientId null) sees the org's full active catalog.
    const tariffs = await this.tariffsService.findSelectable(
      organizationId,
      cartera.clientId,
    );
    // PUBLIC is an anonymous, IP-rate-limited endpoint — never resolve client
    // PII there, or a document number becomes an enumeration vector.
    const existingClient =
      channel === 'INTERNAL' && cartera.clientId
        ? await this.clientRepository.findById(cartera.clientId)
        : null;
    return {
      isNewClient: !cartera.found,
      hasOverdue: cartera.hasOverdue,
      carteraCheckFailed: cartera.checkFailed,
      requiredDocumentCodes,
      tariffs,
      existingClient: existingClient
        ? {
            name: existingClient.name,
            email: existingClient.email,
            phone: existingClient.phone,
          }
        : null,
    };
  }

  // Existing-client path only — new clients must go through draft + submit
  // so RN-09 cannot be skipped. Also rejected once a RUT is declared, since
  // the RUT file upload rule (see submit()) needs a draft to attach to.
  async create(
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    dto: CreateWasteRequest,
  ) {
    await this.assertRutRule(organizationId, dto);
    const cartera = await this.carteraCheckPort.check(
      organizationId,
      dto.requesterDocumentNumber,
    );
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
    return this.persist(organizationId, channel, dto, cartera, null);
  }

  // Single admission path for new clients (and valid for existing too).
  // Re-runs cartera check; precheck response is never trusted.
  async submit(
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    draftId: string,
    dto: CreateWasteRequest,
    token?: string | null,
  ) {
    await this.assertRutRule(organizationId, dto);
    const draft = await this.draftsService.requireUsable(
      draftId,
      organizationId,
      channel,
      token,
    );

    const cartera = await this.carteraCheckPort.check(
      organizationId,
      dto.requesterDocumentNumber,
    );

    const required = new Set<string>();
    if (!cartera.found) {
      const requiredForNewClient =
        await this.catalogsService.requiredDocumentCodes(organizationId);
      requiredForNewClient.forEach((code) => required.add(code));
    }
    // Tabla de campos del CU-01: "si el cliente coloca RUT es obligatorio
    // cargarlo" — independiente de si es cliente nuevo o existente.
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

    return this.persist(organizationId, channel, dto, cartera, draft.id);
  }

  private async persist(
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    dto: CreateWasteRequest,
    cartera: CarteraCheckResult,
    draftId: string | null,
  ) {
    const status = this.resolveStatus(
      dto.requiresTransport,
      cartera.found,
      cartera.hasOverdue,
      cartera.checkFailed,
    );
    const tariffValue = await this.resolveTariffValue(
      organizationId,
      cartera.clientId,
      dto.tariffId,
    );

    const created = await this.wasteRequestRepository.create(organizationId, {
      ...dto,
      channel,
      status,
      clientId: cartera.clientId,
      tariffValue,
      carteraHasOverdue: cartera.found ? cartera.hasOverdue : null,
      carteraCheckedAt: new Date(),
      draftId,
    });

    if (status === 'PENDIENTE_VALIDACION_CLIENTE') {
      try {
        await this.notificationsService.notifyNewClientBlocked(
          organizationId,
          created,
        );
      } catch {
        // Request is already persisted; the block is visible on the board
        // regardless of whether the alert email went through.
      }
    }

    if (status === 'RETENIDA_CARTERA') {
      try {
        await this.notificationsService.notifyCarteraRetained(
          organizationId,
          created,
        );
      } catch {
        // Same as above — the retention is already visible on the board.
      }
    }

    return created;
  }

  private async assertRutRule(organizationId: string, dto: CreateWasteRequest) {
    const code = await this.catalogsService.documentTypeCode(
      organizationId,
      dto.requesterDocumentTypeId,
    );
    if (isRutRequired(code) && !dto.requesterRut?.trim()) {
      throw new BadRequestException(RUT_REQUIRED_MESSAGE);
    }
  }

  // Recomputes the selectable set from clientId (never trusts the tariffId
  // the client sent) and snapshots its value — a later annualIncreasePercent
  // change must not retroactively change what an already-submitted request
  // shows.
  private async resolveTariffValue(
    organizationId: string,
    clientId: string | null,
    tariffId: string | null | undefined,
  ): Promise<number | null> {
    if (!tariffId) return null;
    const selectable = await this.tariffsService.findSelectable(
      organizationId,
      clientId,
    );
    const tariff = selectable.find((t) => t.id === tariffId);
    if (!tariff) {
      throw new BadRequestException('Tarifa no válida para este cliente.');
    }
    return tariff.value;
  }

  // RN-07 (checkFailed) > cliente no encontrado > RN-06 (overdue) > RN-04 (transport).
  private resolveStatus(
    requiresTransport: boolean,
    found: boolean,
    hasOverdue: boolean,
    checkFailed: boolean,
  ): WasteRequestStatus {
    if (checkFailed) return 'PENDIENTE_VALIDACION_CARTERA';
    if (!found) return 'PENDIENTE_VALIDACION_CLIENTE';
    if (hasOverdue) return 'RETENIDA_CARTERA';
    return requiresTransport ? 'PROGRAMADA' : 'PENDIENTE';
  }

  findAll(
    organizationId: string,
    status?: WasteRequestStatus,
    search?: string,
    limit?: number,
    offset?: number,
  ) {
    return this.wasteRequestRepository.findAll(organizationId, {
      status,
      search,
      limit: Math.min(limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: offset ?? 0,
    });
  }

  async findOne(id: string, organizationId: string) {
    const wasteRequest = await this.wasteRequestRepository.findById(id);
    if (!wasteRequest || wasteRequest.organizationId !== organizationId) {
      throw new NotFoundException('Waste request not found');
    }
    return wasteRequest;
  }

  async remove(id: string, organizationId: string) {
    await this.findOne(id, organizationId);
    return this.wasteRequestRepository.remove(id);
  }

  async exportCsv(
    organizationId: string,
    status?: WasteRequestStatus,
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
      nameById(catalogs.wasteType, wr.wasteTypeId),
      String(wr.approximateQuantity),
      nameById(catalogs.measurementUnit, wr.measurementUnitId),
      wr.requiresTransport ? 'Sí' : 'No',
      wr.pickupAddress ?? '',
      nameById(catalogs.pickupFrequency, wr.pickupFrequencyId),
      wr.tariffValue !== null ? String(wr.tariffValue) : '',
      wr.submittedAt.toISOString(),
    ]);

    return toCsv([CSV_HEADER, ...rows]);
  }

  // Manual "Revalidar cliente" action — only legal while blocked pending
  // client validation. Bypasses WASTE_REQUEST_STATUS_TRANSITIONS entirely,
  // same as persist() does at creation time: this is system-computed, not a
  // free staff choice among destinations.
  async revalidateClient(
    id: string,
    organizationId: string,
    actorUserId: string | null,
  ) {
    const wasteRequest = await this.findOne(id, organizationId);
    if (wasteRequest.status !== 'PENDIENTE_VALIDACION_CLIENTE') {
      throw new BadRequestException(
        'Solo aplica a solicitudes pendientes de validación de cliente.',
      );
    }
    const cartera = await this.carteraCheckPort.check(
      organizationId,
      wasteRequest.requesterDocumentNumber,
    );
    const newStatus = this.resolveStatus(
      wasteRequest.requiresTransport,
      cartera.found,
      cartera.hasOverdue,
      cartera.checkFailed,
    );

    return this.wasteRequestRepository.updateStatus(id, {
      status: newStatus,
      clientId: cartera.clientId,
      carteraHasOverdue: cartera.found ? cartera.hasOverdue : null,
      carteraCheckedAt: new Date(),
      statusReason:
        newStatus === 'PENDIENTE_VALIDACION_CLIENTE'
          ? 'Cliente aún no encontrado (revalidación manual).'
          : 'Cliente validado (revalidación manual).',
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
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
      wasteRequest.status === 'RETENIDA_CARTERA' ||
      wasteRequest.status === 'PENDIENTE_VALIDACION_CARTERA' ||
      wasteRequest.status === 'RECHAZADA_CLIENTE';
    if (leavingReview && !dto.reason?.trim()) {
      throw new BadRequestException(
        'Debe indicar un motivo al salir de retención, validación de cartera o rechazo del cliente.',
      );
    }

    if (dto.status === 'COTIZADA') {
      const documents = await this.documentRepository.findByWasteRequest(id);
      const hasQuoteDocument = documents.some(
        (doc) => doc.documentKind === 'COTIZACION',
      );
      if (!hasQuoteDocument) {
        throw new BadRequestException(
          'Debe adjuntar el documento de cotización antes de marcar la solicitud como cotizada.',
        );
      }
    }

    const updated = await this.wasteRequestRepository.updateStatus(id, {
      status: dto.status,
      statusReason: dto.reason?.trim() || null,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
    });

    if (dto.status === 'COTIZADA' && updated.clientId) {
      try {
        await this.clientPortalProvisioning.ensureAccountAndInvite(
          organizationId,
          updated.clientId,
          updated.requesterEmail,
          updated.requesterName,
        );
      } catch {
        // The request is already marked COTIZADA; the invite can be
        // retried by re-saving the status change if the email failed.
      }
    }

    return updated;
  }

  // --- Client portal ---------------------------------------------------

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
    if (wasteRequest.status !== 'COTIZADA') {
      throw new BadRequestException(
        'Solo se puede responder a una solicitud cotizada.',
      );
    }
    if (decision === 'RECHAZADA_CLIENTE' && !reason?.trim()) {
      throw new BadRequestException('Debe indicar un motivo de rechazo.');
    }
    return this.wasteRequestRepository.updateStatus(id, {
      status: decision,
      statusReason: reason?.trim() || null,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
    });
  }
}
