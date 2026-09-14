import { createHash } from 'crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { parseBranding, type PublicQuote, type PublicQuoteRespond } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { FileStorageService } from '../../../../common/storage/file-storage.service';
import type { AuditContext } from '../../../../common/middleware/request-context.types';
import { AuditLogService } from '../../../audit/application/audit-log.service';
import {
  WASTE_REQUEST_DOCUMENT_REPOSITORY,
  type WasteRequestDocumentRepositoryPort,
} from '../domain/ports/waste-request-document.repository.port';
import type { WasteRequestDocument } from '../domain/entities/waste-request-document.entity';
import { WasteRequestsService } from './waste-requests.service';

const QUOTE_DOCUMENT_KIND = 'COTIZACION';

@Injectable()
export class PublicQuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fileStorage: FileStorageService,
    private readonly auditLog: AuditLogService,
    private readonly wasteRequestsService: WasteRequestsService,
    @Inject(WASTE_REQUEST_DOCUMENT_REPOSITORY)
    private readonly documentRepository: WasteRequestDocumentRepositoryPort,
  ) {}

  private async requireUsable(token: string) {
    const wasteRequest = await this.prisma.wasteRequest.findUnique({
      where: { quoteToken: token },
    });
    if (!wasteRequest) {
      throw new NotFoundException('Cotización no encontrada.');
    }
    if (
      !wasteRequest.quoteTokenExpiresAt ||
      wasteRequest.quoteTokenExpiresAt.getTime() < Date.now()
    ) {
      throw new BadRequestException('Este enlace ha expirado.');
    }
    return wasteRequest;
  }

  private async quoteDocuments(
    wasteRequestId: string,
  ): Promise<WasteRequestDocument[]> {
    const documents =
      await this.documentRepository.findByWasteRequest(wasteRequestId);
    return documents.filter((doc) => doc.documentKind === QUOTE_DOCUMENT_KIND);
  }

  private documentsHash(documents: WasteRequestDocument[]): string {
    const fingerprint = documents
      .map((doc) => `${doc.id}:${doc.storagePath}:${doc.sizeBytes}`)
      .sort()
      .join('|');
    return createHash('sha256').update(fingerprint).digest('hex');
  }

  private async organizationInfo(organizationId: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
    });
    return {
      name: organization?.name ?? organizationId,
      branding: parseBranding(organization?.metadata),
    };
  }

  async view(
    token: string,
    auditCtx: AuditContext | undefined,
  ): Promise<PublicQuote> {
    const wasteRequest = await this.requireUsable(token);
    const documents = await this.quoteDocuments(wasteRequest.id);

    await this.auditLog.record({
      action: 'quote.viewed',
      entityType: 'WasteRequest',
      entityId: wasteRequest.id,
      organizationId: wasteRequest.organizationId,
      actorUserId: null,
      requestId: auditCtx?.requestId ?? null,
      ipAddress: auditCtx?.ip ?? null,
      userAgent: auditCtx?.userAgent ?? null,
      metadata: {
        channel: 'public-quote-link',
        folio: wasteRequest.folio,
        documentsHash: this.documentsHash(documents),
        documentIds: documents.map((doc) => doc.id),
      },
    });

    const { name: organizationName, branding } = await this.organizationInfo(
      wasteRequest.organizationId,
    );

    return {
      folio: wasteRequest.folio,
      organizationName,
      branding,
      status: wasteRequest.status,
      pendienteDeProgramacion: wasteRequest.pendienteDeProgramacion,
      quotedValue: wasteRequest.quotedValue
        ? wasteRequest.quotedValue.toNumber()
        : null,
      quoteObservations: wasteRequest.quoteObservations,
      expiresAt: wasteRequest.quoteTokenExpiresAt!.toISOString(),
      respondedAt: wasteRequest.quoteRespondedAt?.toISOString() ?? null,
      documents: documents.map((doc) => ({
        id: doc.id,
        name: doc.originalName,
        mimeType: doc.mimeType,
      })),
    };
  }

  async downloadDocument(token: string, documentId: string) {
    const wasteRequest = await this.requireUsable(token);
    const document = await this.documentRepository.findById(documentId);
    if (
      !document ||
      document.wasteRequestId !== wasteRequest.id ||
      document.documentKind !== QUOTE_DOCUMENT_KIND
    ) {
      throw new NotFoundException('Documento no encontrado.');
    }
    return {
      document,
      absolutePath: this.fileStorage.resolvePath(document.storagePath),
    };
  }

  async respond(
    token: string,
    dto: PublicQuoteRespond,
    auditCtx: AuditContext | undefined,
  ) {
    const wasteRequest = await this.requireUsable(token);

    if (wasteRequest.quoteRespondedAt) {
      throw new BadRequestException(
        'Ya se registró una respuesta para esta cotización.',
      );
    }
    if (
      dto.confirmedEmail.trim().toLowerCase() !==
      wasteRequest.requesterEmail.toLowerCase()
    ) {
      throw new BadRequestException(
        'El correo no coincide con el registrado en la solicitud.',
      );
    }

    const domainWasteRequest = await this.wasteRequestsService.findOne(
      wasteRequest.id,
      wasteRequest.organizationId,
    );
    const updated = await this.wasteRequestsService.applyClientDecision(
      domainWasteRequest,
      dto.decision,
      dto.reason ?? null,
      null,
    );

    const documents = await this.quoteDocuments(wasteRequest.id);
    await this.auditLog.record({
      action:
        dto.decision === 'ACEPTADA_CLIENTE'
          ? 'quote.accepted'
          : 'quote.rejected',
      entityType: 'WasteRequest',
      entityId: wasteRequest.id,
      organizationId: wasteRequest.organizationId,
      actorUserId: null,
      requestId: auditCtx?.requestId ?? null,
      ipAddress: auditCtx?.ip ?? null,
      userAgent: auditCtx?.userAgent ?? null,
      metadata: {
        channel: 'public-quote-link',
        folio: wasteRequest.folio,
        documentsHash: this.documentsHash(documents),
        documentIds: documents.map((doc) => doc.id),
        decision: dto.decision,
        reason: dto.reason ?? null,
        declaredName: dto.declaredName,
        confirmedEmail: dto.confirmedEmail,
      },
    });

    return updated;
  }
}
