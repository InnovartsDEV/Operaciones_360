import { Controller, Get, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { AuditLogService } from '../../application/audit-log.service';

// Scoped to session.activeOrganizationId like everything else — a superadmin
// in support mode sees the target org's log the same way, once they've
// switched into it (see modules/organizations: grantSupportAccess makes them
// a real Member there, no special-casing needed here).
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
}
