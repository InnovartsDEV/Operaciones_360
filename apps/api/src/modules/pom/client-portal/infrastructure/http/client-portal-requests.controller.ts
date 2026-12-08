import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { WasteTypeListQueryDto } from '../../../../tms/waste-types/infrastructure/http/dto/waste-type-list-query.dto';
import { CreateWasteRequestDto } from '../../../waste-requests/infrastructure/http/dto/create-waste-request.dto';
import { ClientPortalRequestsService } from '../../application/client-portal-requests.service';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';

@Roles(['client'])
@RequiresModule('CUSTOMER_PORTAL', 'ORDERS')
@Controller([
  'customer-portal/organizations/:organizationId',
  'client-portal/organizations/:organizationId',
])
export class ClientPortalRequestsController {
  constructor(private readonly service: ClientPortalRequestsService) {}

  @Get('profile')
  profile(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.profile(session.user.id, organizationId);
  }

  @Get('catalogs')
  catalogs(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.catalogs(session.user.id, organizationId);
  }

  @Get('waste-types')
  wasteTypes(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Query() query: WasteTypeListQueryDto,
  ) {
    return this.service.wasteTypes(session.user.id, organizationId, query);
  }

  @Get('catalogs/by-waste-type')
  catalogByWasteType(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Query('wasteTypeId') wasteTypeId: string,
  ) {
    return this.service.catalogByWasteType(
      session.user.id,
      organizationId,
      wasteTypeId,
    );
  }

  @Post('precheck')
  precheck(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.precheck(session.user.id, organizationId);
  }

  @Post('drafts')
  createDraft(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.createDraft(session.user.id, organizationId);
  }

  @Audited('WasteRequestDocument')
  @Post('drafts/:draftId/documents')
  @UseInterceptors(FileInterceptor('file'))
  uploadDraftDocument(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('draftId') draftId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('documentKind') documentKind?: string,
  ) {
    return this.service.uploadDraftDocument(
      session.user.id,
      organizationId,
      draftId,
      documentKind,
      file,
    );
  }

  @Get('drafts/:draftId/documents')
  listDraftDocuments(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('draftId') draftId: string,
  ) {
    return this.service.listDraftDocuments(
      session.user.id,
      organizationId,
      draftId,
    );
  }

  @Audited('WasteRequestDocument')
  @Delete('drafts/:draftId/documents/:documentId')
  deleteDraftDocument(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('draftId') draftId: string,
    @Param('documentId') documentId: string,
  ) {
    return this.service.deleteDraftDocument(
      session.user.id,
      organizationId,
      draftId,
      documentId,
    );
  }

  @Audited('WasteRequest')
  @Post('drafts/:draftId/submit')
  submitDraft(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('draftId') draftId: string,
    @Body() dto: CreateWasteRequestDto,
  ) {
    return this.service.submitDraft(
      session.user.id,
      organizationId,
      draftId,
      dto,
    );
  }

  @Audited('WasteRequest')
  @Post('waste-requests')
  create(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateWasteRequestDto,
  ) {
    return this.service.create(session.user.id, organizationId, dto);
  }
}
