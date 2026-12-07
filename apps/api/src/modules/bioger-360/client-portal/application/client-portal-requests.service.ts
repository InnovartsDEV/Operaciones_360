import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  clientContactEmail,
  type CreateWasteRequest,
  type PortalClientProfile,
  type WasteTypeListQuery,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { WasteTypesService } from '../../../parameters/waste-types/application/waste-types.service';
import { WasteRequestsService } from '../../waste-requests/application/waste-requests.service';
import { WasteRequestDraftsService } from '../../waste-requests/application/waste-request-drafts.service';
import { WasteRequestDocumentsService } from '../../waste-requests/application/waste-request-documents.service';
import { WasteRequestCatalogsService } from '../../waste-requests/application/waste-request-catalogs.service';

@Injectable()
export class ClientPortalRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wasteRequestsService: WasteRequestsService,
    private readonly draftsService: WasteRequestDraftsService,
    private readonly documentsService: WasteRequestDocumentsService,
    private readonly catalogsService: WasteRequestCatalogsService,
    private readonly wasteTypesService: WasteTypesService,
  ) {}

  private async requireClientId(
    userId: string,
    organizationId: string,
  ): Promise<string> {
    const account = await this.prisma.clientPortalAccount.findFirst({
      where: { userId, organizationId, client: { deletedAt: null } },
      select: { clientId: true },
    });
    if (!account) {
      throw new ForbiddenException(
        'No tienes acceso al portal de esta organización.',
      );
    }
    return account.clientId;
  }

  async profile(
    userId: string,
    organizationId: string,
  ): Promise<PortalClientProfile> {
    const clientId = await this.requireClientId(userId, organizationId);
    const client = await this.wasteRequestsService.requireClient(
      organizationId,
      clientId,
    );
    return {
      name: client.name,
      documentNumber: client.documentNumber,
      email: clientContactEmail(client),
      phone: client.phone,
      siesaVerified: client.siesaVerified,
    };
  }

  async catalogs(userId: string, organizationId: string) {
    await this.requireClientId(userId, organizationId);
    return this.catalogsService.forOrganization(organizationId);
  }

  async wasteTypes(
    userId: string,
    organizationId: string,
    query: WasteTypeListQuery,
  ) {
    await this.requireClientId(userId, organizationId);
    const result = await this.wasteTypesService.findAll(organizationId, {
      ...query,
      active: true,
    });
    return Array.isArray(result)
      ? result.filter((wasteType) => wasteType.active)
      : result;
  }

  async catalogByWasteType(
    userId: string,
    organizationId: string,
    wasteTypeId: string,
  ) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.wasteRequestsService.findCatalogByWasteType(
      organizationId,
      wasteTypeId,
      clientId,
    );
  }

  async precheck(userId: string, organizationId: string) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.wasteRequestsService.precheck(organizationId, clientId);
  }

  async createDraft(userId: string, organizationId: string) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.draftsService.create(
      organizationId,
      'PORTAL',
      clientId,
      userId,
    );
  }

  async uploadDraftDocument(
    userId: string,
    organizationId: string,
    draftId: string,
    documentKind: string | undefined,
    file: Express.Multer.File | undefined,
  ) {
    await this.requireClientId(userId, organizationId);
    return this.documentsService.uploadForDraft(
      draftId,
      organizationId,
      'PORTAL',
      documentKind,
      file,
      userId,
    );
  }

  async listDraftDocuments(
    userId: string,
    organizationId: string,
    draftId: string,
  ) {
    await this.requireClientId(userId, organizationId);
    return this.draftsService.listDocuments(
      draftId,
      organizationId,
      'PORTAL',
      userId,
    );
  }

  async deleteDraftDocument(
    userId: string,
    organizationId: string,
    draftId: string,
    documentId: string,
  ) {
    await this.requireClientId(userId, organizationId);
    return this.draftsService.deleteDocument(
      draftId,
      documentId,
      organizationId,
      'PORTAL',
      userId,
    );
  }

  async submitDraft(
    userId: string,
    organizationId: string,
    draftId: string,
    dto: CreateWasteRequest,
  ) {
    await this.requireClientId(userId, organizationId);
    return this.wasteRequestsService.submit(
      organizationId,
      'PORTAL',
      draftId,
      dto,
      userId,
    );
  }

  async create(
    userId: string,
    organizationId: string,
    dto: CreateWasteRequest,
  ) {
    const clientId = await this.requireClientId(userId, organizationId);
    return this.wasteRequestsService.create(
      organizationId,
      'PORTAL',
      clientId,
      dto,
      userId,
    );
  }
}
