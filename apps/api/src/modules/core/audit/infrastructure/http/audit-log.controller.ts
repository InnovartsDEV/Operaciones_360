import { Controller, Get, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { AuditLogService } from '../../application/audit-log.service';

@RequireActiveOrg()
@Controller('audit-logs')
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @MemberHasPermission({ permissions: { auditLog: ['read'] } })
  @Get()
  findAll(
    @Session() session: UserSession,
    @Query('entityType') entityType?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.auditLogService.findAll(
      session.session.activeOrganizationId!,
      entityType,
      limit ? Number(limit) : undefined,
      offset ? Number(offset) : undefined,
    );
  }

  @MemberHasPermission({ permissions: { auditLog: ['read'] } })
  @Get('entity-types')
  findEntityTypes(@Session() session: UserSession) {
    return this.auditLogService.findEntityTypes(
      session.session.activeOrganizationId!,
    );
  }
}
