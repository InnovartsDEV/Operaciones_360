import { unlink } from 'fs/promises';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { assertFileContentMatchesMimeType } from '../../../../common/storage/file-signature';
import type { ConfigService } from '@nestjs/config';
import type { FileStorageService } from '../../../../common/storage/file-storage.service';
import type { Parameter } from '../../../core/parameters/domain/entities/parameter.entity';
import type { ParametersService } from '../../../core/parameters/application/parameters.service';
import type { ParameterTypesService } from '../../../core/parameters/application/parameter-types.service';
import type { WasteRequestDocument } from '../domain/entities/waste-request-document.entity';
import type { WasteRequestDocumentRepositoryPort } from '../domain/ports/waste-request-document.repository.port';
import { deriveDocumentCatalogs } from './document-catalogs';
import { QuoteAuthorizationDocumentsService } from './quote-authorization-documents.service';
import { WasteRequestCatalogsService } from './waste-request-catalogs.service';
import type { OrderStages } from '../../order-workflow/application/order-stages.service';

jest.mock('../../../../common/storage/file-signature', () => ({
  assertFileContentMatchesMimeType: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('fs/promises', () => ({
  unlink: jest.fn().mockResolvedValue(undefined),
}));

function param(code: string, attributes: Record<string, unknown>): Parameter {
  return {
    id: `id-${code}`,
    parameterTypeId: 'type',
    organizationId: 'org-1',
    code,
    name: code,
    description: null,
    active: true,
    attributes,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function doc(kind: string, id = `doc-${kind}`): WasteRequestDocument {
  return {
    id,
    wasteRequestId: 'wr-1',
    draftId: null,
    documentKind: kind,
    originalName: `${kind}.pdf`,
    storagePath: `${id}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 10,
    externalDocumentId: null,
    templateCode: null,
    uploadedAt: new Date(),
  };
}

function file(mimetype = 'application/pdf'): Express.Multer.File {
  return {
    path: '/tmp/up-1.pdf',
    filename: 'up-1.pdf',
    originalname: 'contrato.pdf',
    mimetype,
    size: 123,
  } as Express.Multer.File;
}

const baseRequest = {
  id: 'wr-1',
  organizationId: 'org-1',
  status: 'COTIZADA',
  workflowVersionId: 'wv-1',
  quoteRespondedAt: null as Date | null,
};

function build(
  uploaded: WasteRequestDocument[],
  requiredAttributes: Record<string, unknown> = {},
) {
  const catalogsService = new WasteRequestCatalogsService(
    {} as ParameterTypesService,
    {} as ParametersService,
    { get: () => undefined } as unknown as ConfigService,
    {} as never,
  );
  jest.spyOn(catalogsService, 'forOrganization').mockResolvedValue({
    documentType: [],
    measurementUnit: [],
    vehicleType: [],
    axleConfiguration: [],
    pickupFrequency: [],
    ...deriveDocumentCatalogs<Parameter>({
      clientDocument: [
        param('COTIZACION', { cuando: 'INTERNO' }),
        param('CONTRATO_FIRMADO', {
          cuando: 'COTIZACION_OBLIGATORIO',
          ...requiredAttributes,
        }),
        param('SOPORTE', { cuando: 'AMBOS_OPCIONAL' }),
      ],
      deliverableDocument: [],
      legacy: {
        requiredQuoteDocument: [],
        formTemplate: [],
        dataPolicy: [],
        approvalDocument: [],
        signableDocument: [],
      },
    }),
  });
  const repo = {
    findByWasteRequest: jest.fn().mockResolvedValue(uploaded),
    create: jest.fn().mockResolvedValue({ id: 'new-doc' }),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const fileStorage = {
    resolvePath: (p: string) => `/abs/${p}`,
  } as unknown as FileStorageService;
  const service = new QuoteAuthorizationDocumentsService(
    fileStorage,
    catalogsService,
    repo as unknown as WasteRequestDocumentRepositoryPort,
    { get: () => undefined } as unknown as ConfigService,
    {
      offers: ({ status }: { status: string }, action: string) =>
        Promise.resolve(status === 'COTIZADA' && action === 'CLIENT_ACCEPT'),
    } as unknown as OrderStages,
  );
  return { service, repo };
}

describe('QuoteAuthorizationDocumentsService', () => {
  beforeEach(() => {
    (unlink as jest.Mock).mockClear();
  });

  describe('state', () => {
    it('reports catalog, uploaded and missing required codes', async () => {
      const { service } = build([doc('SOPORTE')]);
      const state = await service.state(baseRequest);
      expect(state.quoteDocumentCatalog.map((c) => c.code)).toEqual([
        'CONTRATO_FIRMADO',
      ]);
      expect(state.uploadedQuoteDocuments).toEqual([]);
      expect(state.missingQuoteDocumentCodes).toEqual(['CONTRATO_FIRMADO']);
      expect(
        state.uploadedOptionalDocuments.map((d) => d.documentKind),
      ).toEqual(['SOPORTE']);
    });

    it('reports nothing missing when required documents are uploaded', async () => {
      const { service } = build([doc('CONTRATO_FIRMADO')]);
      const state = await service.state(baseRequest);
      expect(state.missingQuoteDocumentCodes).toEqual([]);
      expect(state.uploadedQuoteDocuments).toHaveLength(1);
    });
  });

  describe('upload', () => {
    it('creates the document with a safe name and the stored filename', async () => {
      const { service, repo } = build([]);
      await service.upload(baseRequest, 'CONTRATO_FIRMADO', file());
      expect(repo.create).toHaveBeenCalledWith({
        wasteRequestId: 'wr-1',
        documentKind: 'CONTRATO_FIRMADO',
        originalName: 'contrato.pdf',
        storagePath: 'up-1.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 123,
      });
      expect(unlink).not.toHaveBeenCalled();
    });

    it('replaces the existing document when maxFiles is 1', async () => {
      const existing = doc('CONTRATO_FIRMADO', 'old');
      const { service, repo } = build([existing]);
      await service.upload(baseRequest, 'CONTRATO_FIRMADO', file());
      expect(repo.delete).toHaveBeenCalledWith('old');
      expect(unlink).toHaveBeenCalledWith('/abs/old.pdf');
      expect(repo.create).toHaveBeenCalledTimes(1);
    });

    it('rejects when maxFiles is reached and removes the temp file', async () => {
      const { service, repo } = build(
        [doc('CONTRATO_FIRMADO', 'a'), doc('CONTRATO_FIRMADO', 'b')],
        { maxFiles: 2 },
      );
      await expect(
        service.upload(baseRequest, 'CONTRATO_FIRMADO', file()),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(unlink).toHaveBeenCalledWith('/tmp/up-1.pdf');
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('rejects an invalid MIME type and removes the temp file', async () => {
      const { service, repo } = build([]);
      await expect(
        service.upload(
          baseRequest,
          'CONTRATO_FIRMADO',
          file('application/x-msdownload'),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(unlink).toHaveBeenCalledWith('/tmp/up-1.pdf');
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('rejects a file whose content does not match its MIME type and removes the temp file', async () => {
      (assertFileContentMatchesMimeType as jest.Mock).mockRejectedValueOnce(
        new BadRequestException('contenido'),
      );
      const { service, repo } = build([]);
      await expect(
        service.upload(baseRequest, 'CONTRATO_FIRMADO', file()),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(unlink).toHaveBeenCalledWith('/tmp/up-1.pdf');
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('rejects an invalid document kind', async () => {
      const { service, repo } = build([]);
      await expect(
        service.upload(baseRequest, 'NO_EXISTE', file()),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(unlink).toHaveBeenCalledWith('/tmp/up-1.pdf');
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('rejects a missing document kind', async () => {
      const { service } = build([]);
      await expect(
        service.upload(baseRequest, undefined, file()),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects when the request is not COTIZADA', async () => {
      const { service, repo } = build([]);
      await expect(
        service.upload(
          { ...baseRequest, status: 'PROGRAMADA' },
          'CONTRATO_FIRMADO',
          file(),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(unlink).toHaveBeenCalledWith('/tmp/up-1.pdf');
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('rejects when the quote was already responded', async () => {
      const { service } = build([]);
      await expect(
        service.upload(
          { ...baseRequest, quoteRespondedAt: new Date() },
          'CONTRATO_FIRMADO',
          file(),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('assertRequiredUploaded', () => {
    it('throws when required documents are missing', async () => {
      const { service } = build([]);
      await expect(
        service.assertRequiredUploaded(baseRequest),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('resolves when all required documents are uploaded', async () => {
      const { service } = build([doc('CONTRATO_FIRMADO')]);
      await expect(
        service.assertRequiredUploaded(baseRequest),
      ).resolves.toBeUndefined();
    });
  });
});
