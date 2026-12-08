import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
} from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { ClientPortalServicesService } from '../../application/client-portal-services.service';
import { streamFile } from '../../../../../common/http/stream-file';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@Roles(['client'])
@CrossOrganization()
@Controller(['customer-portal/services', 'client-portal/services'])
export class ClientPortalServicesController {
  constructor(private readonly service: ClientPortalServicesService) {}

  @Get()
  list(@Session() session: UserSession, @Query('tab') tab?: string) {
    return this.service.list(
      session.user.id,
      tab === 'realizados' ? 'realizados' : 'activos',
    );
  }

  @Get(':id')
  one(
    @Session() session: UserSession,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.findOne(session.user.id, id);
  }

  @SkipApiResponse()
  @Get(':id/collection-evidence/photos/:photoId')
  async photo(
    @Session() session: UserSession,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('photoId') photoId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { absolutePath, mimeType } = await this.service.getPhoto(
      session.user.id,
      id,
      photoId,
    );
    res.set({ 'Content-Type': mimeType, 'Cache-Control': 'private' });
    return streamFile(absolutePath);
  }
}
