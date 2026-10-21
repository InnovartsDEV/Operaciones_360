import { createHash } from 'crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  parseBranding,
  type PublicQuote,
  type PublicQuoteRespond,
} from '@repo/shared';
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
import { WasteRequestCatalogsService } from './waste-request-catalogs.service';
import { QuoteAuthorizationDocumentsService } from './quote-authorization-documents.service';

const QUOTE_DOCUMENT_KIND = 'COTIZACION';

@Injectable()
export class PublicQuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fileStorage: FileStorageService,
    private readonly auditLog: AuditLogService,
    private readonly wasteRequestsService: WasteRequestsService,
    private readonly catalogsService: WasteRequestCatalogsService,
    @Inject(WASTE_REQUEST_DOCUMENT_REPOSITORY)
    private readonly documentRepository: WasteRequestDocumentRepositoryPort,
    private readonly quoteAuthorizationDocuments: QuoteAuthorizationDocumentsService,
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

    const authorizationDocuments =
      await this.quoteAuthorizationDocuments.state(wasteRequest);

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

    const breakdown = await this.wasteRequestsService.buildQuoteBreakdownFor(
      wasteRequest.organizationId,
      await this.wasteRequestsService.findOne(
        wasteRequest.id,
        wasteRequest.organizationId,
      ),
    );

    return {
      breakdown,
      folio: wasteRequest.folio,
      organizationName,
      branding,
      status: wasteRequest.status,
      clientId: wasteRequest.clientId,
      carteraCheckFailed: wasteRequest.carteraCheckFailed,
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
        documentKind: doc.documentKind,
      })),
      ...authorizationDocuments,
    };
  }

  async downloadDocument(token: string, documentId: string) {
    const wasteRequest = await this.requireUsable(token);
    const document = await this.documentRepository.findById(documentId);
    if (!document || document.wasteRequestId !== wasteRequest.id) {
      throw new NotFoundException('Documento no encontrado.');
    }
    if (document.documentKind !== QUOTE_DOCUMENT_KIND) {
      const catalogs = await this.catalogsService.forOrganization(
        wasteRequest.organizationId,
      );
      const requiredQuoteDocumentCodes =
        this.catalogsService.requiredQuoteDocumentCodes(catalogs);
      const signableDocumentCodes =
        this.catalogsService.signableDocumentCodes(catalogs);
      const optionalQuoteDocumentCodes =
        this.catalogsService.optionalQuoteDocumentCodes(catalogs);
      if (
        !requiredQuoteDocumentCodes.includes(document.documentKind) &&
        !signableDocumentCodes.includes(document.documentKind) &&
        !optionalQuoteDocumentCodes.includes(document.documentKind)
      ) {
        throw new NotFoundException('Documento no encontrado.');
      }
    }
    return {
      document,
      absolutePath: this.fileStorage.resolvePath(document.storagePath),
    };
  }

  async uploadDocument(
    token: string,
    documentKind: string | undefined,
    file: Express.Multer.File | undefined,
  ): Promise<WasteRequestDocument> {
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo.');
    }
    let wasteRequest: Awaited<ReturnType<typeof this.requireUsable>>;
    try {
      wasteRequest = await this.requireUsable(token);
    } catch (error) {
      await this.quoteAuthorizationDocuments.discard(file);
      throw error;
    }

    return this.quoteAuthorizationDocuments.upload(
      wasteRequest,
      documentKind,
      file,
    );
  }

  async verifyEmail(token: string, confirmedEmail: string) {
    const wasteRequest = await this.requireUsable(token);

    this.assertEmailMatches(wasteRequest, confirmedEmail);
    return { ok: true };
  }

  private assertEmailMatches(
    wasteRequest: {
      requesterEmail: string;
    },
    confirmedEmail: string,
  ) {
    if (
      confirmedEmail.trim().toLowerCase() !==
      wasteRequest.requesterEmail.toLowerCase()
    ) {
      throw new BadRequestException(
        'El correo no coincide con el registrado en la solicitud.',
      );
    }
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
    this.assertEmailMatches(wasteRequest, dto.confirmedEmail);

    if (dto.decision === 'ACEPTADA_CLIENTE') {
      await this.quoteAuthorizationDocuments.assertRequiredUploaded(
        wasteRequest,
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
