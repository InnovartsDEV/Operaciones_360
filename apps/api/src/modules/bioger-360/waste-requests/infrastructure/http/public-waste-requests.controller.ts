import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ThrottlerGuard, Throttle } from '@nestjs/throttler';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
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

// Anonymous entry point for the CU-01 form (link web / kiosco / WhatsApp) —
// the organization comes from the URL slug instead of a session, and every
// route is rate-limited per IP since there's no auth to gate abuse.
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
  ) {}

  // Bare minimum to render the page header and confirm the slug is real
  // before showing the form — never expose more than name/slug here.
  @Get()
  async organization(@Param('orgSlug') orgSlug: string) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return { name: organization.name, slug: organization.slug };
  }

  @Get('catalogs')
  async catalogs(@Param('orgSlug') orgSlug: string) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.catalogsService.forOrganization(organization.id);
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

  // Existing-client path (no draft). New clients are rejected server-side.
  @Post()
  async create(
    @Param('orgSlug') orgSlug: string,
    @Body() dto: CreateWasteRequestDto,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.wasteRequestsService.create(organization.id, 'PUBLIC', dto);
  }
}
