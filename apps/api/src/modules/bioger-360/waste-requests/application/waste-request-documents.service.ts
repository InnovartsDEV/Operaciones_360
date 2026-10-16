import { unlink } from 'fs/promises';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { safeFileName } from '../../../../common/http/content-disposition';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_QUOTE_DOCUMENT_MIME_TYPES,
  FileStorageService,
} from '../../../../common/storage/file-storage.service';
import { assertFileContentMatchesMimeType } from '../../../../common/storage/file-signature';
import {
  WASTE_REQUEST_DOCUMENT_REPOSITORY,
  type WasteRequestDocumentRepositoryPort,
} from '../domain/ports/waste-request-document.repository.port';
import { WasteRequestCatalogsService } from './waste-request-catalogs.service';
import { WasteRequestDraftsService } from './waste-request-drafts.service';
import { WasteRequestsService } from './waste-requests.service';

@Injectable()
export class WasteRequestDocumentsService {
  constructor(
    @Inject(WASTE_REQUEST_DOCUMENT_REPOSITORY)
    private readonly documentRepository: WasteRequestDocumentRepositoryPort,
    private readonly wasteRequestsService: WasteRequestsService,
    private readonly draftsService: WasteRequestDraftsService,
    private readonly catalogsService: WasteRequestCatalogsService,
    private readonly fileStorage: FileStorageService,
  ) {}

  async upload(
    wasteRequestId: string,
    organizationId: string,
    documentKind: string | undefined,
    file: Express.Multer.File | undefined,
    actorUserId: string,
  ) {
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo.');
    }

    const isQuoteDocument = documentKind === 'COTIZACION';

    try {
      if (!documentKind?.trim()) {
        throw new BadRequestException('documentKind es obligatorio.');
      }
      const [, catalogs] = await Promise.all([
        this.wasteRequestsService.assertCanManage(
          wasteRequestId,
          organizationId,
          actorUserId,
        ),
        this.catalogsService.forOrganization(organizationId),
      ]);
      const isSignableDocument = catalogs.signableDocument.some(
        (p) => p.code === documentKind,
      );
      const isRequiredQuoteDocument =
        !isSignableDocument &&
        this.catalogsService
          .requiredQuoteDocumentCodes(catalogs)
          .includes(documentKind);
      if (isSignableDocument) {
        this.catalogsService.assertSignableDocumentKind(catalogs, documentKind);
      } else if (!isRequiredQuoteDocument) {
        this.catalogsService.assertDocumentKind(catalogs, documentKind);
      }
      const isMultiFile =
        isQuoteDocument || isSignableDocument || isRequiredQuoteDocument;
      const allowedMimeTypes = isMultiFile
        ? ALLOWED_QUOTE_DOCUMENT_MIME_TYPES
        : ALLOWED_DOCUMENT_MIME_TYPES;
      if (!allowedMimeTypes.includes(file.mimetype)) {
        throw new BadRequestException(
          isMultiFile
            ? `Formato de archivo no permitido: ${file.mimetype}. Solo se aceptan PDF, JPG, PNG, Word o Excel.`
            : `Formato de archivo no permitido: ${file.mimetype}. Solo se aceptan PDF, JPG o PNG.`,
        );
      }
      await assertFileContentMatchesMimeType(file);

      const existing =
        await this.documentRepository.findByWasteRequest(wasteRequestId);
      const existingOfKind = existing.filter(
        (doc) => doc.documentKind === documentKind,
      );

      if (isMultiFile) {
        const maxFiles = isSignableDocument
          ? this.catalogsService.signableDocumentMaxFiles(
              catalogs,
              documentKind,
            )
          : isRequiredQuoteDocument
            ? this.catalogsService.quoteDocumentMaxFiles(catalogs, documentKind)
            : this.catalogsService.documentMaxFiles(catalogs, documentKind);
        if (existingOfKind.length >= maxFiles) {
          throw new BadRequestException(
            `Ya alcanzaste el máximo de ${maxFiles} documentos para esta solicitud. Elimina uno para cargar otro.`,
          );
        }
      } else {
        for (const doc of existingOfKind) {
          await this.documentRepository.delete(doc.id);
          await unlink(this.fileStorage.resolvePath(doc.storagePath)).catch(
            () => undefined,
          );
        }
      }
    } catch (error) {
      await unlink(file.path).catch(() => undefined);
      throw error;
    }

    return this.documentRepository.create({
      wasteRequestId,
      documentKind,
      originalName: safeFileName(file.originalname),
      storagePath: file.filename,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    });
  }

  async remove(
    wasteRequestId: string,
    organizationId: string,
    documentId: string,
    actorUserId: string,
  ) {
    await this.wasteRequestsService.assertCanManage(
      wasteRequestId,
      organizationId,
      actorUserId,
    );
    const document = await this.documentRepository.findById(documentId);
    if (!document || document.wasteRequestId !== wasteRequestId) {
      throw new NotFoundException('Document not found');
    }
    await this.documentRepository.delete(document.id);
    await unlink(this.fileStorage.resolvePath(document.storagePath)).catch(
      () => undefined,
    );
    return { id: document.id };
  }

  async uploadForDraft(
    draftId: string,
    organizationId: string,
    channel: 'PUBLIC' | 'INTERNAL',
    documentKind: string | undefined,
    file: Express.Multer.File | undefined,
    token?: string | null,
  ) {
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo.');
    }

    try {
      if (!documentKind?.trim()) {
        throw new BadRequestException('documentKind es obligatorio.');
      }
      const [, catalogs] = await Promise.all([
        this.draftsService.requireUsable(
          draftId,
          organizationId,
          channel,
          token,
        ),
        this.catalogsService.forOrganization(organizationId),
      ]);
      this.catalogsService.assertDocumentKind(catalogs, documentKind);
      if (!ALLOWED_DOCUMENT_MIME_TYPES.includes(file.mimetype)) {
        throw new BadRequestException(
          `Formato de archivo no permitido: ${file.mimetype}. Solo se aceptan PDF, JPG o PNG.`,
        );
      }
      await assertFileContentMatchesMimeType(file);
    } catch (error) {
      await unlink(file.path).catch(() => undefined);
      throw error;
    }

    const existing = await this.documentRepository.findByDraft(draftId);
    for (const doc of existing) {
      if (doc.documentKind === documentKind) {
        await this.documentRepository.delete(doc.id);
        await unlink(this.fileStorage.resolvePath(doc.storagePath)).catch(
          () => undefined,
        );
      }
    }

    return this.documentRepository.create({
      draftId,
      documentKind,
      originalName: safeFileName(file.originalname),
      storagePath: file.filename,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    });
  }

  async list(wasteRequestId: string, organizationId: string) {
    await this.wasteRequestsService.findOne(wasteRequestId, organizationId);
    return this.documentRepository.findByWasteRequest(wasteRequestId);
  }

  async findForDownload(
    wasteRequestId: string,
    organizationId: string,
    documentId: string,
  ) {
    await this.wasteRequestsService.findOne(wasteRequestId, organizationId);
    const document = await this.documentRepository.findById(documentId);
    if (!document || document.wasteRequestId !== wasteRequestId) {
      throw new NotFoundException('Document not found');
    }
    return {
      document,
      absolutePath: this.fileStorage.resolvePath(document.storagePath),
    };
  }
}
