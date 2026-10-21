import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { FileStorageService } from '../../../../common/storage/file-storage.service';
import type { Parameter } from '../../../parameters/domain/entities/parameter.entity';
import type { ParametersService } from '../../../parameters/application/parameters.service';
import type { ParameterTypesService } from '../../../parameters/application/parameter-types.service';
import type { WasteRequestDocument } from '../domain/entities/waste-request-document.entity';
import type { WasteRequestDocumentRepositoryPort } from '../domain/ports/waste-request-document.repository.port';
import { deriveDocumentCatalogs } from './document-catalogs';
import {
  WasteRequestCatalogsService,
  type WasteRequestCatalogs,
} from './waste-request-catalogs.service';
import { WasteRequestDocumentsService } from './waste-request-documents.service';
import type { WasteRequestDraftsService } from './waste-request-drafts.service';
import type { WasteRequestsService } from './waste-requests.service';

jest.mock('../../../../common/storage/file-signature', () => ({
  assertFileContentMatchesMimeType: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('./waste-requests.service', () => ({
  WasteRequestsService: class {},
}));

const WORD_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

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

function catalogs(): WasteRequestCatalogs {
  return {
    documentType: [],
    wasteType: [],
    measurementUnit: [],
    vehicleType: [],
    pickupFrequency: [],
    ...deriveDocumentCatalogs<Parameter>({
      clientDocument: [
        param('RUT', { cuando: 'SOLICITUD_OBLIGATORIO' }),
        param('COTIZACION', { cuando: 'INTERNO', maxFiles: 3 }),
        param('CONTRATO_FIRMADO', {
          cuando: 'COTIZACION_OBLIGATORIO',
          maxFiles: 2,
        }),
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
  };
}

function existingDocs(kind: string, count: number): WasteRequestDocument[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${kind}-${index}`,
    wasteRequestId: 'wr-1',
    draftId: null,
    documentKind: kind,
    originalName: `${kind}-${index}.pdf`,
    storagePath: `${kind}-${index}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 10,
    uploadedAt: new Date(),
  }));
}

function file(mimetype: string): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'archivo.docx',
    encoding: '7bit',
    mimetype,
    size: 100,
    destination: '',
    filename: 'stored.docx',
    path: 'Z:/no-existe/stored.docx',
  } as Express.Multer.File;
}

function build(existing: WasteRequestDocument[]) {
  const catalogsService = new WasteRequestCatalogsService(
    {} as ParameterTypesService,
    {} as ParametersService,
    { get: () => undefined } as unknown as ConfigService,
    {} as PrismaService,
  );
  jest.spyOn(catalogsService, 'forOrganization').mockResolvedValue(catalogs());
  const documentRepository = {
    findByWasteRequest: jest.fn().mockResolvedValue(existing),
    delete: jest.fn().mockResolvedValue(undefined),
    create: jest
      .fn()
      .mockImplementation((data: object) =>
        Promise.resolve({ id: 'new', ...data }),
      ),
  };
  const service = new WasteRequestDocumentsService(
    documentRepository as unknown as WasteRequestDocumentRepositoryPort,
    {
      assertCanManage: jest.fn().mockResolvedValue(undefined),
    } as unknown as WasteRequestsService,
    {} as WasteRequestDraftsService,
    catalogsService,
    {
      resolvePath: (p: string) => `Z:/no-existe/${p}`,
    } as unknown as FileStorageService,
  );
  return { service, documentRepository };
}

describe('WasteRequestDocumentsService.upload (personal)', () => {
  it('acepta COTIZACION multi-archivo sin reemplazar los anteriores', async () => {
    const { service, documentRepository } = build(
      existingDocs('COTIZACION', 2),
    );

    await service.upload(
      'wr-1',
      'org-1',
      'COTIZACION',
      file(WORD_MIME),
      'user-1',
    );

    expect(documentRepository.delete).not.toHaveBeenCalled();
    expect(documentRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        documentKind: 'COTIZACION',
        mimeType: WORD_MIME,
      }),
    );
  });

  it('respeta el máximo de COTIZACION', async () => {
    const { service, documentRepository } = build(
      existingDocs('COTIZACION', 3),
    );

    await expect(
      service.upload('wr-1', 'org-1', 'COTIZACION', file(WORD_MIME), 'user-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(documentRepository.create).not.toHaveBeenCalled();
  });

  it('acepta documentos obligatorios de cotización multi-archivo con formatos Office', async () => {
    const { service, documentRepository } = build(
      existingDocs('CONTRATO_FIRMADO', 1),
    );

    await service.upload(
      'wr-1',
      'org-1',
      'CONTRATO_FIRMADO',
      file(WORD_MIME),
      'user-1',
    );

    expect(documentRepository.delete).not.toHaveBeenCalled();
    expect(documentRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ documentKind: 'CONTRATO_FIRMADO' }),
    );
  });

  it('limita los documentos obligatorios de cotización con su maxFiles', async () => {
    const { service } = build(existingDocs('CONTRATO_FIRMADO', 2));

    await expect(
      service.upload(
        'wr-1',
        'org-1',
        'CONTRATO_FIRMADO',
        file(WORD_MIME),
        'user-1',
      ),
    ).rejects.toThrow('máximo de 2 documentos');
  });

  it('los documentos de solicitud siguen siendo de un solo archivo PDF/JPG/PNG', async () => {
    const { service, documentRepository } = build(existingDocs('RUT', 1));

    await expect(
      service.upload('wr-1', 'org-1', 'RUT', file(WORD_MIME), 'user-1'),
    ).rejects.toBeInstanceOf(BadRequestException);

    await service.upload(
      'wr-1',
      'org-1',
      'RUT',
      file('application/pdf'),
      'user-1',
    );
    expect(documentRepository.delete).toHaveBeenCalledWith('RUT-0');
  });

  it('rechaza códigos fuera del catálogo', async () => {
    const { service } = build([]);

    await expect(
      service.upload(
        'wr-1',
        'org-1',
        'OTRO',
        file('application/pdf'),
        'user-1',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
