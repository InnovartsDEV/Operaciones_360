import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Res,
  Sse,
} from '@nestjs/common';
import type { Response } from 'express';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ClientPortalNotificationsService } from '../../application/client-portal-notifications.service';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';

@Roles(['client'])
@CrossOrganization()
@Controller('customer-portal/notifications')
export class ClientPortalNotificationsController {
  constructor(private readonly service: ClientPortalNotificationsService) {}

  @Get()
  list(@Session() session: UserSession) {
    return this.service.list(session.user.id);
  }

  @SkipApiResponse()
  @Sse('stream')
  stream(
    @Session() session: UserSession,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('X-Accel-Buffering', 'no');
    return this.service.stream(session.user.id);
  }

  @Patch('read-all')
  readAll(@Session() session: UserSession) {
    return this.service.markAllRead(session.user.id);
  }

  @Patch(':id/read')
  read(
    @Session() session: UserSession,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.markRead(session.user.id, id);
  }
}
