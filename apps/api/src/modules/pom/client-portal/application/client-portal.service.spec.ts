import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../platform/prisma/prisma.service';
import type { WasteRequestDocumentsService } from '../../waste-requests/application/waste-request-documents.service';
import type { WasteRequestCatalogsService } from '../../waste-requests/application/waste-request-catalogs.service';
import type { QuoteAuthorizationDocumentsService } from '../../waste-requests/application/quote-authorization-documents.service';
import { ClientPortalService } from './client-portal.service';
import { templateOffers } from '../../order-workflow/testing/template-workflow';

jest.mock('../../waste-requests/application/waste-requests.service', () => ({
  WasteRequestsService: class {},
}));

const accounts = [{ organizationId: 'org-1', clientId: 'client-1' }];

function build(status = 'COTIZADA') {
  const prisma = {
    clientPortalAccount: { findMany: jest.fn().mockResolvedValue(accounts) },
  };
  const wasteRequestsService = {
    findOneForClientPortal: jest.fn().mockResolvedValue({
      id: 'wr-1',
      organizationId: 'org-1',
      status,
      quoteRespondedAt: null,
    }),
    respondAsClient: jest.fn().mockResolvedValue({ id: 'wr-1' }),
    offersAction: templateOffers,
  };
  const quoteDocs = {
    assertRequiredUploaded: jest.fn().mockResolvedValue(undefined),
    upload: jest.fn().mockResolvedValue({ id: 'doc-1' }),
    discard: jest.fn().mockResolvedValue(undefined),
    state: jest.fn(),
  };
  const service = new ClientPortalService(
    prisma as unknown as PrismaService,
    wasteRequestsService as never,
    {} as WasteRequestDocumentsService,
    {} as WasteRequestCatalogsService,
    quoteDocs as unknown as QuoteAuthorizationDocumentsService,
    {} as never,
    {} as never,
  );
  return { service, wasteRequestsService, quoteDocs };
}

const file = { path: '/tmp/up.pdf' } as Express.Multer.File;

describe('ClientPortalService', () => {
  describe('respond', () => {
    it('blocks acceptance when required documents are missing', async () => {
      const { service, wasteRequestsService, quoteDocs } = build();
      quoteDocs.assertRequiredUploaded.mockRejectedValue(
        new BadRequestException('faltan'),
      );
      await expect(
        service.respond('user-1', 'wr-1', 'ACEPTADA_CLIENTE', null),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(wasteRequestsService.respondAsClient).not.toHaveBeenCalled();
    });

    it('accepts when all required documents are uploaded', async () => {
      const { service, wasteRequestsService, quoteDocs } = build();
      await service.respond('user-1', 'wr-1', 'ACEPTADA_CLIENTE', null);
      expect(quoteDocs.assertRequiredUploaded).toHaveBeenCalledTimes(1);
      expect(wasteRequestsService.respondAsClient).toHaveBeenCalledWith(
        'wr-1',
        accounts,
        'ACEPTADA_CLIENTE',
        null,
        'user-1',
        null,
      );
    });

    it('skips the document check when the request is not COTIZADA', async () => {
      const { service, wasteRequestsService, quoteDocs } = build('PROGRAMADA');
      await service.respond('user-1', 'wr-1', 'ACEPTADA_CLIENTE', null);
      expect(quoteDocs.assertRequiredUploaded).not.toHaveBeenCalled();
      expect(wasteRequestsService.respondAsClient).toHaveBeenCalledTimes(1);
    });

    it('does not check documents when rejecting', async () => {
      const { service, wasteRequestsService, quoteDocs } = build();
      await service.respond('user-1', 'wr-1', 'RECHAZADA_CLIENTE', 'caro');
      expect(quoteDocs.assertRequiredUploaded).not.toHaveBeenCalled();
      expect(wasteRequestsService.respondAsClient).toHaveBeenCalledTimes(1);
    });
  });

  describe('uploadMyQuoteDocument', () => {
    it('discards the file and rethrows when the request is not owned', async () => {
      const { service, wasteRequestsService, quoteDocs } = build();
      wasteRequestsService.findOneForClientPortal.mockRejectedValue(
        new NotFoundException(),
      );
      await expect(
        service.uploadMyQuoteDocument('user-1', 'wr-9', 'CONTRATO', file),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(quoteDocs.discard).toHaveBeenCalledWith(file);
      expect(quoteDocs.upload).not.toHaveBeenCalled();
    });

    it('rejects when no file is attached', async () => {
      const { service, quoteDocs } = build();
      await expect(
        service.uploadMyQuoteDocument('user-1', 'wr-1', 'CONTRATO', undefined),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(quoteDocs.upload).not.toHaveBeenCalled();
    });

    it('delegates the upload for an owned request', async () => {
      const { service, quoteDocs } = build();
      await service.uploadMyQuoteDocument('user-1', 'wr-1', 'CONTRATO', file);
      expect(quoteDocs.upload).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'wr-1' }),
        'CONTRATO',
        file,
      );
    });
  });

  describe('listMyRequests', () => {
    it('adds document type and measurement unit names', async () => {
      const prisma = {
        clientPortalAccount: {
          findMany: jest.fn().mockResolvedValue(accounts),
        },
        parameter: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ id: 'doc-type', name: 'NIT', code: 'NIT' }]),
        },
      };
      const wasteRequestsService = {
        findAllForClientPortal: jest.fn().mockResolvedValue([
          {
            id: 'wr-1',
            requesterDocumentTypeId: 'doc-type',
            items: [],
          },
        ]),
      };
      const service = new ClientPortalService(
        prisma as unknown as PrismaService,
        wasteRequestsService as never,
        {} as WasteRequestDocumentsService,
        {} as WasteRequestCatalogsService,
        {} as QuoteAuthorizationDocumentsService,
        {} as never,
        {} as never,
      );

      const [request] = await service.listMyRequests('user-1');

      expect(prisma.parameter.findMany).toHaveBeenCalledWith({
        where: { id: { in: ['doc-type'] } },
        select: { id: true, name: true, code: true },
      });
      expect(
        (request as unknown as { requesterDocumentType: unknown })
          .requesterDocumentType,
      ).toEqual({
        id: 'doc-type',
        name: 'NIT',
        code: 'NIT',
      });
    });
  });
});
