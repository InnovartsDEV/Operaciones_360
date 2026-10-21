import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PublicQuoteRespond } from '@repo/shared';
import type { FileStorageService } from '../../../../common/storage/file-storage.service';
import type { AuditLogService } from '../../../audit/application/audit-log.service';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { Parameter } from '../../../parameters/domain/entities/parameter.entity';
import type { ParametersService } from '../../../parameters/application/parameters.service';
import type { ParameterTypesService } from '../../../parameters/application/parameter-types.service';
import type { WasteRequestDocument } from '../domain/entities/waste-request-document.entity';
import type { WasteRequestDocumentRepositoryPort } from '../domain/ports/waste-request-document.repository.port';
import { deriveDocumentCatalogs } from './document-catalogs';
import { PublicQuotesService } from './public-quotes.service';
import { QuoteAuthorizationDocumentsService } from './quote-authorization-documents.service';
import { WasteRequestCatalogsService } from './waste-request-catalogs.service';
import type { WasteRequestsService } from './waste-requests.service';

jest.mock('./waste-requests.service', () => ({
  WasteRequestsService: class {},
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

function doc(kind: string): WasteRequestDocument {
  return {
    id: `doc-${kind}`,
    wasteRequestId: 'wr-1',
    draftId: null,
    documentKind: kind,
    originalName: `${kind}.pdf`,
    storagePath: `${kind}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 10,
    uploadedAt: new Date(),
  };
}

const dto: PublicQuoteRespond = {
  decision: 'ACEPTADA_CLIENTE',
  confirmedEmail: 'cliente@example.com',
  declaredName: 'Cliente',
} as PublicQuoteRespond;

function build(uploaded: WasteRequestDocument[]) {
  const catalogsService = new WasteRequestCatalogsService(
    {} as ParameterTypesService,
    {} as ParametersService,
    { get: () => undefined } as unknown as ConfigService,
    {} as PrismaService,
  );
  jest.spyOn(catalogsService, 'forOrganization').mockResolvedValue({
    documentType: [],
    wasteType: [],
    measurementUnit: [],
    vehicleType: [],
    pickupFrequency: [],
    ...deriveDocumentCatalogs<Parameter>({
      clientDocument: [
        param('COTIZACION', { cuando: 'INTERNO' }),
        param('CONTRATO_FIRMADO', { cuando: 'COTIZACION_OBLIGATORIO' }),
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
  const wasteRequest = {
    id: 'wr-1',
    organizationId: 'org-1',
    folio: 'F-1',
    requesterEmail: 'cliente@example.com',
    quoteTokenExpiresAt: new Date(Date.now() + 60_000),
    quoteRespondedAt: null,
  };
  const prisma = {
    wasteRequest: { findUnique: jest.fn().mockResolvedValue(wasteRequest) },
  };
  const wasteRequestsService = {
    findOne: jest.fn().mockResolvedValue(wasteRequest),
    applyClientDecision: jest.fn().mockResolvedValue({ id: 'wr-1' }),
  };
  const repo = {
    findByWasteRequest: jest.fn().mockResolvedValue(uploaded),
  } as unknown as WasteRequestDocumentRepositoryPort;
  const quoteAuthorizationDocuments = new QuoteAuthorizationDocumentsService(
    {} as FileStorageService,
    catalogsService,
    repo,
  );
  const service = new PublicQuotesService(
    prisma as unknown as PrismaService,
    {} as FileStorageService,
    {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as AuditLogService,
    wasteRequestsService as unknown as WasteRequestsService,
    catalogsService,
    repo,
    quoteAuthorizationDocuments,
  );
  return { service, wasteRequestsService };
}

describe('PublicQuotesService.respond', () => {
  it('bloquea la autorización si falta un documento "Obligatorio para autorizar la cotización"', async () => {
    const { service, wasteRequestsService } = build([
      doc('COTIZACION'),
      doc('SOPORTE'),
    ]);

    await expect(
      service.respond('token', dto, undefined),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(wasteRequestsService.applyClientDecision).not.toHaveBeenCalled();
  });

  it('autoriza cuando el documento obligatorio de cotización está cargado', async () => {
    const { service, wasteRequestsService } = build([
      doc('COTIZACION'),
      doc('CONTRATO_FIRMADO'),
    ]);

    await service.respond('token', dto, undefined);

    expect(wasteRequestsService.applyClientDecision).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'wr-1' }),
      'ACEPTADA_CLIENTE',
      null,
      null,
    );
  });
});
