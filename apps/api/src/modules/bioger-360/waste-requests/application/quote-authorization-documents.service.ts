import { unlink } from 'fs/promises';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { QuoteAuthorizationDocuments } from '@repo/shared';
import { safeFileName } from '../../../../common/http/content-disposition';
import {
  ALLOWED_QUOTE_DOCUMENT_MIME_TYPES,
  FileStorageService,
} from '../../../../common/storage/file-storage.service';
import { assertFileContentMatchesMimeType } from '../../../../common/storage/file-signature';
import {
  WASTE_REQUEST_DOCUMENT_REPOSITORY,
  type WasteRequestDocumentRepositoryPort,
} from '../domain/ports/waste-request-document.repository.port';
import type { WasteRequestDocument } from '../domain/entities/waste-request-document.entity';
import { WasteRequestCatalogsService } from './waste-request-catalogs.service';

type WasteRequestRef = { id: string; organizationId: string };

@Injectable()
export class QuoteAuthorizationDocumentsService {
  constructor(
    private readonly fileStorage: FileStorageService,
    private readonly catalogsService: WasteRequestCatalogsService,
    @Inject(WASTE_REQUEST_DOCUMENT_REPOSITORY)
    private readonly documentRepository: WasteRequestDocumentRepositoryPort,
  ) {}

  private templateUrlOf(
    attributes: Record<string, unknown> | null | undefined,
  ) {
    const url = attributes?.url;
    return typeof url === 'string' && url ? url : null;
  }

  private ofKinds(
    documents: WasteRequestDocument[],
    codes: string[],
  ): WasteRequestDocument[] {
    if (codes.length === 0) return [];
    return documents.filter((doc) => codes.includes(doc.documentKind));
  }

  private toView(doc: WasteRequestDocument) {
    return {
      id: doc.id,
      name: doc.originalName,
      mimeType: doc.mimeType,
      documentKind: doc.documentKind,
    };
  }

  async state(
    wasteRequest: WasteRequestRef,
  ): Promise<QuoteAuthorizationDocuments> {
    const catalogs = await this.catalogsService.forOrganization(
      wasteRequest.organizationId,
    );
    const documents = await this.documentRepository.findByWasteRequest(
      wasteRequest.id,
    );

    const requiredQuoteDocumentCodes =
      this.catalogsService.requiredQuoteDocumentCodes(catalogs);
    const uploadedQuoteDocuments = this.ofKinds(
      documents,
      requiredQuoteDocumentCodes,
    );
    const uploadedQuoteDocumentKinds = new Set(
      uploadedQuoteDocuments.map((doc) => doc.documentKind),
    );
    const missingQuoteDocumentCodes = requiredQuoteDocumentCodes.filter(
      (code) => !uploadedQuoteDocumentKinds.has(code),
    );

    const signableDocuments = this.ofKinds(
      documents,
      this.catalogsService.signableDocumentCodes(catalogs),
    );

    const optionalQuoteDocumentCodes =
      this.catalogsService.optionalQuoteDocumentCodes(catalogs);
    const uploadedOptionalDocuments = this.ofKinds(
      documents,
      optionalQuoteDocumentCodes,
    );

    return {
      quoteDocumentCatalog: catalogs.requiredQuoteDocument.map((p) => ({
        code: p.code,
        name: p.name,
        maxFiles: this.catalogsService.quoteDocumentMaxFiles(catalogs, p.code),
        templateUrl: this.templateUrlOf(p.attributes),
      })),
      uploadedQuoteDocuments: uploadedQuoteDocuments.map((doc) =>
        this.toView(doc),
      ),
      missingQuoteDocumentCodes,
      signableDocuments: signableDocuments.map((doc) => this.toView(doc)),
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
      uploadedOptionalDocuments: uploadedOptionalDocuments.map((doc) =>
        this.toView(doc),
      ),
    };
  }

  async missingRequiredCodes(wasteRequest: WasteRequestRef): Promise<string[]> {
    const catalogs = await this.catalogsService.forOrganization(
      wasteRequest.organizationId,
    );
    const requiredQuoteDocumentCodes =
      this.catalogsService.requiredQuoteDocumentCodes(catalogs);
    const documents = await this.documentRepository.findByWasteRequest(
      wasteRequest.id,
    );
    const uploadedKinds = new Set(
      this.ofKinds(documents, requiredQuoteDocumentCodes).map(
        (doc) => doc.documentKind,
      ),
    );
    return requiredQuoteDocumentCodes.filter(
      (code) => !uploadedKinds.has(code),
    );
  }

  async assertRequiredUploaded(wasteRequest: WasteRequestRef): Promise<void> {
    const missing = await this.missingRequiredCodes(wasteRequest);
    if (missing.length > 0) {
      throw new BadRequestException(
        'Debe adjuntar todos los documentos requeridos antes de autorizar la cotización.',
      );
    }
  }

  async upload(
    wasteRequest: WasteRequestRef & {
      status: string;
      quoteRespondedAt: Date | null;
    },
    documentKind: string | undefined,
    file: Express.Multer.File,
  ): Promise<WasteRequestDocument> {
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
      await assertFileContentMatchesMimeType(file);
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
          `Ya cargaste el máximo de ${maxFiles} documentos para este tipo. Si necesitas cambiar alguno, comunícate con tu asesor comercial.`,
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

  async discard(file: Express.Multer.File | undefined): Promise<void> {
    if (file) {
      await unlink(file.path).catch(() => undefined);
    }
  }
}
