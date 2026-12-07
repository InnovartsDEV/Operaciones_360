import { Controller, Get, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { EmailLogService } from '../../application/email-log.service';
import { ListEmailLogsDto } from './dto/list-email-logs.dto';

@RequireActiveOrg()
@Controller('email-logs')
export class EmailLogController {
  constructor(private readonly emailLogService: EmailLogService) {}

  @MemberHasPermission({ permissions: { notification: ['read'] } })
  @Get()
  findAll(@Session() session: UserSession, @Query() dto: ListEmailLogsDto) {
    return this.emailLogService.findAll(
      session.session.activeOrganizationId!,
      dto,
    );
  }
}
