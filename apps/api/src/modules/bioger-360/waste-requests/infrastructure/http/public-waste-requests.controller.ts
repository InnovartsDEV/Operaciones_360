import {
  Body,
  Controller,
  Get,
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
import { CreateWasteRequestDto } from './dto/create-waste-request.dto';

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

  @Post()
  async create(
    @Param('orgSlug') orgSlug: string,
    @Body() dto: CreateWasteRequestDto,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.wasteRequestsService.create(organization.id, 'PUBLIC', dto);
  }

  @Post(':id/documents')
  @UseInterceptors(FileInterceptor('file'))
  async uploadDocument(
    @Param('orgSlug') orgSlug: string,
    @Param('id') wasteRequestId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('documentKind') documentKind?: string,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.documentsService.upload(
      wasteRequestId,
      organization.id,
      documentKind,
      file,
    );
  }

  @Get(':id/documents')
  async listDocuments(
    @Param('orgSlug') orgSlug: string,
    @Param('id') wasteRequestId: string,
  ) {
    const organization = await this.organizationsService.findBySlug(orgSlug);
    return this.documentsService.list(wasteRequestId, organization.id);
  }
}
