import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { contentDisposition } from '../../../../../common/http/content-disposition';
import { WasteRequestDocumentsService } from '../../application/waste-request-documents.service';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';
import { streamFile } from '../../../../../common/http/stream-file';

@RequireActiveOrg()
@RequiresModule('ORDERS')
@Controller([
  'orders/:wasteRequestId/documents',
  'waste-requests/:wasteRequestId/documents',
])
export class WasteRequestDocumentsController {
  constructor(
    private readonly documentsService: WasteRequestDocumentsService,
  ) {}

  @Audited('WasteRequestDocument')
  @MemberHasPermission({ permissions: { wasteRequest: ['manageDocuments'] } })
  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @Session() session: UserSession,
    @Param('wasteRequestId') wasteRequestId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('documentKind') documentKind?: string,
  ) {
    return this.documentsService.upload(
      wasteRequestId,
      session.session.activeOrganizationId!,
      documentKind,
      file,
      session.user.id,
    );
  }

  @Audited('WasteRequestDocument')
  @MemberHasPermission({ permissions: { wasteRequest: ['manageDocuments'] } })
  @Delete(':documentId')
  remove(
    @Session() session: UserSession,
    @Param('wasteRequestId') wasteRequestId: string,
    @Param('documentId') documentId: string,
  ) {
    return this.documentsService.remove(
      wasteRequestId,
      session.session.activeOrganizationId!,
      documentId,
      session.user.id,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['read'] } })
  @Get()
  list(
    @Session() session: UserSession,
    @Param('wasteRequestId') wasteRequestId: string,
  ) {
    return this.documentsService.list(
      wasteRequestId,
      session.session.activeOrganizationId!,
    );
  }

  @SkipApiResponse()
  @MemberHasPermission({ permissions: { wasteRequest: ['read'] } })
  @Get(':documentId')
  async download(
    @Session() session: UserSession,
    @Param('wasteRequestId') wasteRequestId: string,
    @Param('documentId') documentId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { document, absolutePath } =
      await this.documentsService.findForDownload(
        wasteRequestId,
        session.session.activeOrganizationId!,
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
}
