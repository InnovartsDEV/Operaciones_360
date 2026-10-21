import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ThrottlerGuard, Throttle } from '@nestjs/throttler';
import { AllowAnonymous, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { parseBranding } from '@repo/shared';
import { WasteTypesService } from '../../../../parameters/waste-types/application/waste-types.service';
import { WasteTypeListQueryDto } from '../../../../parameters/waste-types/infrastructure/http/dto/waste-type-list-query.dto';
import { OrganizationsService } from '../../../../organizations/application/organizations.service';
import { WasteRequestsService } from '../../application/waste-requests.service';
import { WasteRequestDocumentsService } from '../../application/waste-request-documents.service';
import { WasteRequestCatalogsService } from '../../application/waste-request-catalogs.service';
import { WasteRequestDraftsService } from '../../application/waste-request-drafts.service';
import {
  CreateWasteRequestDraftDto,
  CreateWasteRequestDto,
  WasteRequestPrecheckDto,
} from './dto/create-waste-request.dto';

@AllowAnonymous()
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 20, ttl: 60000 } })
@Controller('public/waste-requests/:orgSlug')
export class PublicWasteRequestsController {
  constructor(
    private readonly organizationsService: OrganizationsService,
    private readonly wasteRequestsService: WasteRequestsService,
    private readonly documentsService: WasteRequestDocumentsService,
    private readonly catalogsService: WasteRequestCatalogsService,
    private readonly draftsService: WasteRequestDraftsService,
    private readonly wasteTypesService: WasteTypesService,
  ) {}

  @Get()
  async organization(@Param('orgSlug') orgSlug: string) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    const branding = parseBranding(organization.metadata);
    return {
      name: organization.name,
      slug: organization.slug,
      branding: {
        ...branding,
        logoUrl: organization.logo ?? branding.logoUrl,
      },
    };
  }

  @Get('me')
  async me(
    @Param('orgSlug') orgSlug: string,
    @Session() session: UserSession | null,
  ) {
    const rawRole = session?.user.role;
    const roles = Array.isArray(rawRole)
      ? rawRole
      : (rawRole?.split(',').map((r) => r.trim()) ?? []);
    if (!session || !roles.includes('client')) return null;
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.wasteRequestsService.findPortalClientProfile(
      organization.id,
      session.user.id,
    );
  }

  @Get('catalogs')
  async catalogs(@Param('orgSlug') orgSlug: string) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.catalogsService.forOrganization(organization.id);
  }

  @Get('waste-types')
  async wasteTypes(
    @Param('orgSlug') orgSlug: string,
    @Query() query: WasteTypeListQueryDto,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    const result = await this.wasteTypesService.findAll(organization.id, {
      ...query,
      active: true,
    });
    return Array.isArray(result)
      ? result.filter((wasteType) => wasteType.active)
      : result;
  }

  @Get('catalogs/by-waste-type')
  async catalogByWasteType(
    @Param('orgSlug') orgSlug: string,
    @Query('wasteTypeId') wasteTypeId: string,
    @Query('documentNumber') documentNumber: string,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.wasteRequestsService.findCatalogByWasteType(
      organization.id,
      wasteTypeId,
      documentNumber,
    );
  }

  @Post('precheck')
  async precheck(
    @Param('orgSlug') orgSlug: string,
    @Body() dto: WasteRequestPrecheckDto,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.wasteRequestsService.precheck(
      organization.id,
      dto.documentNumber,
      'PUBLIC',
    );
  }

  @Post('drafts')
  async createDraft(
    @Param('orgSlug') orgSlug: string,
    @Body() dto: CreateWasteRequestDraftDto,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.draftsService.create(
      organization.id,
      'PUBLIC',
      dto.documentNumber,
    );
  }

  @Post('drafts/:draftId/documents')
  @UseInterceptors(FileInterceptor('file'))
  async uploadDraftDocument(
    @Param('orgSlug') orgSlug: string,
    @Param('draftId') draftId: string,
    @Headers('x-draft-token') token: string | undefined,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('documentKind') documentKind?: string,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.documentsService.uploadForDraft(
      draftId,
      organization.id,
      'PUBLIC',
      documentKind,
      file,
      token,
    );
  }

  @Get('drafts/:draftId/documents')
  async listDraftDocuments(
    @Param('orgSlug') orgSlug: string,
    @Param('draftId') draftId: string,
    @Headers('x-draft-token') token: string | undefined,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.draftsService.listDocuments(
      draftId,
      organization.id,
      'PUBLIC',
      token,
    );
  }

  @Delete('drafts/:draftId/documents/:documentId')
  async deleteDraftDocument(
    @Param('orgSlug') orgSlug: string,
    @Param('draftId') draftId: string,
    @Param('documentId') documentId: string,
    @Headers('x-draft-token') token: string | undefined,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.draftsService.deleteDocument(
      draftId,
      documentId,
      organization.id,
      'PUBLIC',
      token,
    );
  }

  @Post('drafts/:draftId/submit')
  async submitDraft(
    @Param('orgSlug') orgSlug: string,
    @Param('draftId') draftId: string,
    @Headers('x-draft-token') token: string | undefined,
    @Body() dto: CreateWasteRequestDto,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.wasteRequestsService.submit(
      organization.id,
      'PUBLIC',
      draftId,
      dto,
      token,
    );
  }

  @Post()
  async create(
    @Param('orgSlug') orgSlug: string,
    @Body() dto: CreateWasteRequestDto,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.wasteRequestsService.create(organization.id, 'PUBLIC', dto);
  }
}
