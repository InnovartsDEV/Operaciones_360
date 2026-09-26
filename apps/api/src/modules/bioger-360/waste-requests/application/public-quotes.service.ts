import { createHash } from 'crypto';
import { unlink } from 'fs/promises';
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
import { safeFileName } from '../../../../common/http/content-disposition';
import {
  ALLOWED_QUOTE_DOCUMENT_MIME_TYPES,
  FileStorageService,
} from '../../../../common/storage/file-storage.service';
import type { AuditContext } from '../../../../common/middleware/request-context.types';
import { AuditLogService } from '../../../audit/application/audit-log.service';
import {
  WASTE_REQUEST_DOCUMENT_REPOSITORY,
  type WasteRequestDocumentRepositoryPort,
} from '../domain/ports/waste-request-document.repository.port';
import type { WasteRequestDocument } from '../domain/entities/waste-request-document.entity';
import { WasteRequestsService } from './waste-requests.service';
import { WasteRequestCatalogsService } from './waste-request-catalogs.service';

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

  private templateUrlOf(attributes: Record<string, unknown> | null | undefined) {
    const url = attributes?.url;
    return typeof url === 'string' && url ? url : null;
  }

  private async quoteDocuments(
    wasteRequestId: string,
  ): Promise<WasteRequestDocument[]> {
    const documents =
      await this.documentRepository.findByWasteRequest(wasteRequestId);
    return documents.filter((doc) => doc.documentKind === QUOTE_DOCUMENT_KIND);
  }

  private async uploadedQuoteAuthDocuments(
    wasteRequestId: string,
    requiredCodes: string[],
  ): Promise<WasteRequestDocument[]> {
    if (requiredCodes.length === 0) return [];
    const documents =
      await this.documentRepository.findByWasteRequest(wasteRequestId);
    return documents.filter((doc) => requiredCodes.includes(doc.documentKind));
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

    const catalogs = await this.catalogsService.forOrganization(
      wasteRequest.organizationId,
    );
    const requiredQuoteDocumentCodes =
      this.catalogsService.requiredQuoteDocumentCodes(catalogs);
    const uploadedQuoteDocuments = await this.uploadedQuoteAuthDocuments(
      wasteRequest.id,
      requiredQuoteDocumentCodes,
    );
    const uploadedQuoteDocumentKinds = new Set(
      uploadedQuoteDocuments.map((doc) => doc.documentKind),
    );
    const missingQuoteDocumentCodes = requiredQuoteDocumentCodes.filter(
      (code) => !uploadedQuoteDocumentKinds.has(code),
    );

    const signableDocumentCodes =
      this.catalogsService.signableDocumentCodes(catalogs);
    const signableDocuments = await this.uploadedQuoteAuthDocuments(
      wasteRequest.id,
      signableDocumentCodes,
    );

    const optionalQuoteDocumentCodes =
      this.catalogsService.optionalQuoteDocumentCodes(catalogs);
    const uploadedOptionalDocuments = await this.uploadedQuoteAuthDocuments(
      wasteRequest.id,
      optionalQuoteDocumentCodes,
    );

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
      quoteDocumentCatalog: catalogs.requiredQuoteDocument.map((p) => ({
        code: p.code,
        name: p.name,
        maxFiles: this.catalogsService.quoteDocumentMaxFiles(catalogs, p.code),
        templateUrl: this.templateUrlOf(p.attributes),
      })),
      uploadedQuoteDocuments: uploadedQuoteDocuments.map((doc) => ({
        id: doc.id,
        name: doc.originalName,
        mimeType: doc.mimeType,
        documentKind: doc.documentKind,
      })),
      missingQuoteDocumentCodes,
      signableDocuments: signableDocuments.map((doc) => ({
        id: doc.id,
        name: doc.originalName,
        mimeType: doc.mimeType,
        documentKind: doc.documentKind,
      })),
      optionalDocumentCatalog: catalogs.requiredDocument
        .filter((p) => optionalQuoteDocumentCodes.includes(p.code))
        .map((p) => ({
          code: p.code,
          name: p.name,
          maxFiles: this.catalogsService.quoteDocumentMaxFiles(
            catalogs,
            p.code,
          ),
          templateUrl: this.templateUrlOf(p.attributes),
        })),
      uploadedOptionalDocuments: uploadedOptionalDocuments.map((doc) => ({
        id: doc.id,
        name: doc.originalName,
        mimeType: doc.mimeType,
        documentKind: doc.documentKind,
      })),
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
    const wasteRequest = await this.requireUsable(token);

    try {
      if (wasteRequest.status !== 'COTIZADA') {
        throw new BadRequestException(
          'Solo se pueden adjuntar documentos mientras la cotización está pendiente de respuesta.',
        );
      }
      if (wasteRequest.quoteRespondedAt) {
        throw new BadRequestException(
          'Ya se registró una respuesta para esta cotización.',
        );
      }
      if (!documentKind?.trim()) {
        throw new BadRequestException('documentKind es obligatorio.');
      }
      const catalogs = await this.catalogsService.forOrganization(
        wasteRequest.organizationId,
      );
      this.catalogsService.assertQuoteDocumentKind(catalogs, documentKind);
      if (!ALLOWED_QUOTE_DOCUMENT_MIME_TYPES.includes(file.mimetype)) {
        throw new BadRequestException(
          `Formato de archivo no permitido: ${file.mimetype}. Solo se aceptan PDF, JPG, PNG, Word o Excel.`,
        );
      }
      const existing = await this.documentRepository.findByWasteRequest(
        wasteRequest.id,
      );
      const existingOfKind = existing.filter(
        (doc) => doc.documentKind === documentKind,
      );
      const maxFiles = this.catalogsService.quoteDocumentMaxFiles(
        catalogs,
        documentKind,
      );
      if (maxFiles === 1) {
        for (const doc of existingOfKind) {
          await this.documentRepository.delete(doc.id);
          await unlink(this.fileStorage.resolvePath(doc.storagePath)).catch(
            () => undefined,
          );
        }
      } else if (existingOfKind.length >= maxFiles) {
        throw new BadRequestException(
          `Ya alcanzaste el máximo de ${maxFiles} documentos para este tipo. Elimina uno para cargar otro.`,
        );
      }
    } catch (error) {
      await unlink(file.path).catch(() => undefined);
      throw error;
    }

    return this.documentRepository.create({
      wasteRequestId: wasteRequest.id,
      documentKind,
      originalName: safeFileName(file.originalname),
      storagePath: file.filename,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    });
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
      const catalogs = await this.catalogsService.forOrganization(
        wasteRequest.organizationId,
      );
      const requiredQuoteDocumentCodes =
        this.catalogsService.requiredQuoteDocumentCodes(catalogs);
      const uploadedQuoteDocuments = await this.uploadedQuoteAuthDocuments(
        wasteRequest.id,
        requiredQuoteDocumentCodes,
      );
      const uploadedQuoteDocumentKinds = new Set(
        uploadedQuoteDocuments.map((doc) => doc.documentKind),
      );
      const missingQuoteDocumentCodes = requiredQuoteDocumentCodes.filter(
        (code) => !uploadedQuoteDocumentKinds.has(code),
      );
      if (missingQuoteDocumentCodes.length > 0) {
        throw new BadRequestException(
          'Debe adjuntar todos los documentos requeridos antes de autorizar la cotización.',
        );
      }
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
