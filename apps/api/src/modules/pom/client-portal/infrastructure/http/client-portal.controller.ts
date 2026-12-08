import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { contentDisposition } from '../../../../../common/http/content-disposition';
import { ClientPortalService } from '../../application/client-portal.service';
import { ClientRespondDto } from './dto/client-respond.dto';
import {
  ProposeRequestDeliveryDto,
  RequestDeliveryWindowChangeDto,
} from '../../../../yms/delivery-proposals/infrastructure/http/dto/delivery-proposal.dto';
import { streamFile } from '../../../../../common/http/stream-file';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@Roles(['client'])
@CrossOrganization()
@Controller(['customer-portal', 'client-portal'])
export class ClientPortalController {
  constructor(private readonly service: ClientPortalService) {}

  @Get('waste-requests')
  list(@Session() session: UserSession) {
    return this.service.listMyRequests(session.user.id);
  }

  @Get('organizations')
  organizations(@Session() session: UserSession) {
    return this.service.myOrganizations(session.user.id);
  }

  @Get('waste-requests/:id')
  one(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.getMyRequestDetail(session.user.id, id);
  }

  @SkipApiResponse()
  @Get('waste-requests/:id/collection-evidence/photos/:photoId')
  async evidencePhoto(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('photoId') photoId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { absolutePath, mimeType } = await this.service.getMyEvidencePhoto(
      session.user.id,
      id,
      photoId,
    );
    res.set({ 'Content-Type': mimeType, 'Cache-Control': 'private' });
    return streamFile(absolutePath);
  }

  @Get('waste-requests/:id/catalogs')
  catalogs(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.getMyRequestCatalogs(session.user.id, id);
  }

  @Get('waste-requests/:id/quote-documents')
  quoteDocuments(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.getMyQuoteDocuments(session.user.id, id);
  }

  @Audited('WasteRequestDocument')
  @Post('waste-requests/:id/documents')
  @UseInterceptors(FileInterceptor('file'))
  uploadDocument(
    @Session() session: UserSession,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('documentKind') documentKind?: string,
  ) {
    return this.service.uploadMyQuoteDocument(
      session.user.id,
      id,
      documentKind,
      file,
    );
  }

  @Get('waste-requests/:id/documents')
  documents(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.listMyRequestDocuments(session.user.id, id);
  }

  @SkipApiResponse()
  @Get('waste-requests/:id/documents/:documentId')
  async download(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { document, absolutePath } =
      await this.service.downloadMyRequestDocument(
        session.user.id,
        id,
        documentId,
      );
    res.set({
      'Content-Type': document.mimeType,
      'Content-Disposition': contentDisposition(
        'attachment',
        document.originalName,
      ),
    });
    return streamFile(absolutePath);
  }

  @Audited('DeliveryProposal')
  @Post('waste-requests/:id/delivery-proposal')
  proposeRequestDelivery(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: ProposeRequestDeliveryDto,
  ) {
    return this.service.proposeRequestDelivery(session.user.id, id, dto);
  }

  @Audited('DeliveryProposal')
  @Post('waste-requests/:id/delivery-window-change')
  requestDeliveryWindowChange(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: RequestDeliveryWindowChangeDto,
  ) {
    return this.service.requestDeliveryWindowChange(session.user.id, id, dto);
  }

  @Audited('WasteRequest')
  @Post('waste-requests/:id/respond')
  respond(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: ClientRespondDto,
  ) {
    return this.service.respond(
      session.user.id,
      id,
      dto.decision,
      dto.reason?.trim() || null,
      dto.delivery ?? null,
    );
  }
}
