import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { WasteRequestStatus } from '@prisma/client';
import {
  isRutRequired,
  RUT_REQUIRED_MESSAGE,
  WASTE_REQUEST_STATUS_TRANSITIONS,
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
  type WasteRequestRepositoryPort,
} from '../domain/ports/waste-request.repository.port';
import {
  WASTE_REQUEST_DOCUMENT_REPOSITORY,
  type WasteRequestDocumentRepositoryPort,
} from '../domain/ports/waste-request-document.repository.port';
import { WasteRequestCatalogsService } from './waste-request-catalogs.service';
import { WasteRequestDraftsService } from './waste-request-drafts.service';

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

@Injectable()
export class WasteRequestsService {
  constructor(
    @Inject(WASTE_REQUEST_REPOSITORY)
    private readonly wasteRequestRepository: WasteRequestRepositoryPort,
    @Inject(WASTE_REQUEST_DOCUMENT_REPOSITORY)
    private readonly documentRepository: WasteRequestDocumentRepositoryPort,
    @Inject(CARTERA_CHECK_PORT)
    private readonly carteraCheckPort: CarteraCheckPort,
    private readonly catalogsService: WasteRequestCatalogsService,
    private readonly draftsService: WasteRequestDraftsService,
  ) {}

  async precheck(
    organizationId: string,
    documentNumber: string,
  ): Promise<WasteRequestPrecheckResult> {
    const cartera = await this.carteraCheckPort.check(
      organizationId,
      documentNumber,
    );
    const requiredDocumentCodes = cartera.found
      ? []
      : await this.catalogsService.requiredDocumentCodes(organizationId);
    return {
      isNewClient: !cartera.found,
      hasOverdue: cartera.hasOverdue,
      carteraCheckFailed: cartera.checkFailed,
      requiredDocumentCodes,
    };
  }

  // Existing-client path only — new clients must go through draft + submit
  // so RN-09 cannot be skipped.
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

    if (!cartera.found) {
      const required =
        await this.catalogsService.requiredDocumentCodes(organizationId);
      const uploaded = await this.documentRepository.findByDraft(draft.id);
      const uploadedKinds = new Set(uploaded.map((d) => d.documentKind));
      const missing = required.filter((code) => !uploadedKinds.has(code));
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
      cartera.hasOverdue,
      cartera.checkFailed,
    );

    return this.wasteRequestRepository.create(organizationId, {
      ...dto,
      channel,
      status,
      clientId: cartera.clientId,
      carteraHasOverdue: cartera.found ? cartera.hasOverdue : null,
      carteraCheckedAt: new Date(),
      draftId,
    });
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

  // RN-07 (checkFailed) > RN-06 (overdue) > RN-04 (transport).
  private resolveStatus(
    requiresTransport: boolean,
    hasOverdue: boolean,
    checkFailed: boolean,
  ): WasteRequestStatus {
    if (checkFailed) return 'PENDIENTE_VALIDACION_CARTERA';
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
    if (dto.status === 'PENDIENTE_VALIDACION_CARTERA') {
      throw new BadRequestException(
        'PENDIENTE_VALIDACION_CARTERA no es un destino manual.',
      );
    }

    const leavingReview =
      wasteRequest.status === 'RETENIDA_CARTERA' ||
      wasteRequest.status === 'PENDIENTE_VALIDACION_CARTERA';
    if (leavingReview && !dto.reason?.trim()) {
      throw new BadRequestException(
        'Debe indicar un motivo al salir de retención o validación de cartera.',
      );
    }

    return this.wasteRequestRepository.updateStatus(id, {
      status: dto.status,
      statusReason: dto.reason?.trim() || null,
      statusChangedAt: new Date(),
      statusChangedBy: actorUserId,
    });
  }
}
