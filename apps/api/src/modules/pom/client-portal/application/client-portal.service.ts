import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ORGANIZATION_MODULES,
  parseBranding,
  type ClientRespondWasteRequest,
  type OrganizationModuleCode,
  type ProposeRequestDeliveryWindow,
  type RequestDeliveryWindowChange,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { CollectionEvidenceService } from '../../../tms/scheduled-services/application/collection-evidence.service';
import { ClientTripSummaryService } from '../../../yms/disposal-trips/application/client-trip-summary.service';
import { WasteRequestsService } from '../../waste-requests/application/waste-requests.service';
import { WasteRequestDocumentsService } from '../../waste-requests/application/waste-request-documents.service';
import { WasteRequestCatalogsService } from '../../waste-requests/application/waste-request-catalogs.service';
import { QuoteAuthorizationDocumentsService } from '../../waste-requests/application/quote-authorization-documents.service';
import { getEnabledModules } from '../../../../lib/organization-modules';
import { getOrganizationSettings } from '../../../../lib/organization-settings';
import type { SequenceFormat } from '@repo/shared';

@Injectable()
export class ClientPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wasteRequestsService: WasteRequestsService,
    private readonly documentsService: WasteRequestDocumentsService,
    private readonly catalogsService: WasteRequestCatalogsService,
    private readonly quoteAuthorizationDocuments: QuoteAuthorizationDocumentsService,
    private readonly collectionEvidence: CollectionEvidenceService,
    private readonly tripSummaries: ClientTripSummaryService,
  ) {}

  private async myAccounts(userId: string) {
    const accounts = await this.prisma.clientPortalAccount.findMany({
      where: { userId },
      select: { organizationId: true, clientId: true },
    });
    return accounts;
  }

  async listMyRequests(userId: string) {
    const accounts = await this.myAccounts(userId);
    const requests =
      await this.wasteRequestsService.findAllForClientPortal(accounts);
    if (requests.length === 0) return requests;

    const parameterIds = new Set(
      requests.map((request) => request.requesterDocumentTypeId),
    );

    const parameters = await this.prisma.parameter.findMany({
      where: { id: { in: [...parameterIds] } },
      select: { id: true, name: true, code: true },
    });
    const parametersById = new Map(
      parameters.map((parameter) => [parameter.id, parameter]),
    );

    return requests.map((request) => {
      const documentType = parametersById.get(request.requesterDocumentTypeId);
      return {
        ...request,
        requesterDocumentType: documentType
          ? {
              id: documentType.id,
              name: documentType.name,
              code: documentType.code,
            }
          : null,
      };
    });
  }

  async myOrganizations(userId: string) {
    const accounts = await this.myAccounts(userId);
    const organizationIds = [...new Set(accounts.map((a) => a.organizationId))];
    const organizations = await this.prisma.organization.findMany({
      where: { id: { in: organizationIds } },
      select: {
        id: true,
        name: true,
        slug: true,
        logo: true,
        metadata: true,
      },
    });
    const clientIdByOrg = new Map(
      accounts.map((a) => [a.organizationId, a.clientId]),
    );
    const clients = await this.prisma.client.findMany({
      where: { id: { in: accounts.map((a) => a.clientId) } },
      select: { id: true, siesaVerified: true },
    });
    const siesaVerifiedByClient = new Map(
      clients.map((client) => [client.id, client.siesaVerified]),
    );
    const modulesByOrg = new Map(
      await Promise.all(
        organizations.map(async (org) => {
          const modules = await getEnabledModules(this.prisma, org.id);
          const enabledModules: OrganizationModuleCode[] =
            ORGANIZATION_MODULES.filter((module) => modules.has(module));
          return [org.id, enabledModules] as const;
        }),
      ),
    );
    const ticketFormatByOrg = new Map(
      await Promise.all(
        organizations.map(async (org) => {
          const settings = await getOrganizationSettings(
            this.prisma,
            org.id,
            'SEQUENCES',
          );
          return [org.id, settings.weighingTicket] as const;
        }),
      ),
    );
    return organizations.map((org) => {
      const branding = parseBranding(org.metadata);
      const clientId = clientIdByOrg.get(org.id) ?? null;
      const enabledModules = modulesByOrg.get(org.id) ?? [];
      return {
        organizationId: org.id,
        organizationName: org.name,
        organizationSlug: org.slug,
        clientId,
        clientSiesaVerified: clientId
          ? (siesaVerifiedByClient.get(clientId) ?? false)
          : false,
        wasteEnabled: enabledModules.includes('WASTE'),
        enabledModules,
        weighingTicketFormat: ticketFormatByOrg.get(org.id) as SequenceFormat,
        branding: { ...branding, logoUrl: org.logo ?? branding.logoUrl },
      };
    });
  }

  async getMyRequest(userId: string, id: string) {
    const accounts = await this.myAccounts(userId);
    return this.wasteRequestsService.findOneForClientPortal(id, accounts);
  }

  async getMyRequestDetail(userId: string, id: string) {
    const wasteRequest =
      await this.wasteRequestsService.findOneForClientPortalWithProgress(
        id,
        await this.myAccounts(userId),
      );
    const serviceDetails = await Promise.all(
      wasteRequest.services.map(async (service) => {
        const [collectionEvidence, weighing] = await Promise.all([
          this.collectionEvidence.findOne(
            wasteRequest.organizationId,
            service.id,
          ),
          this.tripSummaries.findWeighingForService(
            wasteRequest.organizationId,
            service.id,
          ),
        ]);
        return { serviceId: service.id, collectionEvidence, weighing };
      }),
    );
    return { ...wasteRequest, serviceDetails };
  }

  async getMyEvidencePhoto(userId: string, id: string, photoId: string) {
    const wasteRequest = await this.getMyRequest(userId, id);
    for (const service of wasteRequest.services) {
      try {
        return await this.collectionEvidence.getPhoto(
          wasteRequest.organizationId,
          service.id,
          photoId,
        );
      } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
      }
    }
    throw new NotFoundException('Evidencia no encontrada.');
  }

  async getMyRequestCatalogs(userId: string, id: string) {
    const wasteRequest = await this.getMyRequest(userId, id);
    return this.catalogsService.forOrganization(wasteRequest.organizationId);
  }

  async listMyRequestDocuments(userId: string, id: string) {
    const wasteRequest = await this.getMyRequest(userId, id);
    return this.documentsService.list(id, wasteRequest.organizationId);
  }

  async downloadMyRequestDocument(
    userId: string,
    id: string,
    documentId: string,
  ) {
    const wasteRequest = await this.getMyRequest(userId, id);
    return this.documentsService.findForDownload(
      id,
      wasteRequest.organizationId,
      documentId,
    );
  }

  async getMyQuoteDocuments(userId: string, id: string) {
    const wasteRequest = await this.getMyRequest(userId, id);
    return this.quoteAuthorizationDocuments.state(wasteRequest);
  }

  async uploadMyQuoteDocument(
    userId: string,
    id: string,
    documentKind: string | undefined,
    file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo.');
    }
    const wasteRequest = await this.getMyRequest(userId, id).catch(
      async (error: unknown) => {
        await this.quoteAuthorizationDocuments.discard(file);
        throw error;
      },
    );
    return this.quoteAuthorizationDocuments.upload(
      wasteRequest,
      documentKind,
      file,
    );
  }

  async proposeRequestDelivery(
    userId: string,
    id: string,
    dto: ProposeRequestDeliveryWindow,
  ) {
    const accounts = await this.myAccounts(userId);
    return this.wasteRequestsService.proposeRequestDelivery(
      id,
      accounts,
      dto,
      userId,
    );
  }

  async requestDeliveryWindowChange(
    userId: string,
    id: string,
    dto: RequestDeliveryWindowChange,
  ) {
    const accounts = await this.myAccounts(userId);
    return this.wasteRequestsService.requestDeliveryWindowChange(
      id,
      accounts,
      dto,
      userId,
    );
  }

  async respond(
    userId: string,
    id: string,
    decision: ClientRespondWasteRequest['decision'],
    reason: string | null,
    delivery: ClientRespondWasteRequest['delivery'] | null = null,
  ) {
    const accounts = await this.myAccounts(userId);
    if (decision === 'ACEPTADA_CLIENTE') {
      const wasteRequest =
        await this.wasteRequestsService.findOneForClientPortal(id, accounts);
      if (
        await this.wasteRequestsService.offersAction(
          wasteRequest,
          'CLIENT_ACCEPT',
        )
      ) {
        await this.quoteAuthorizationDocuments.assertRequiredUploaded(
          wasteRequest,
        );
      }
    }
    return this.wasteRequestsService.respondAsClient(
      id,
      accounts,
      decision,
      reason,
      userId,
      delivery ?? null,
    );
  }
}
