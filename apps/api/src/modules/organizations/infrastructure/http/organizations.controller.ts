import { Controller, Get, Param, Post } from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { OrganizationsService } from '../../application/organizations.service';

// Global-role gated (User.role === 'superadmin', better-auth admin plugin —
// see apps/api/src/lib/Auth.ts), not org-scoped: this is how a support
// account reaches organizations it isn't a member of. `RequireActiveOrg`
// deliberately isn't used here.
@Roles(['superadmin'])
@Controller('admin/organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  findAll() {
    return this.organizationsService.findAll();
  }

  // Grants the calling superadmin an 'admin' Member row in the target org
  // (upsert, re-asserted every call) so every existing org-scoped screen and
  // permission check keeps working unmodified once they switch into it via
  // authClient.organization.setActive — no parallel "act as" plumbing needed
  // through areas/parameters/members/roles.
  @Audited('OrganizationSupportAccess')
  @Post(':id/access')
  grantAccess(@Session() session: UserSession, @Param('id') id: string) {
    return this.organizationsService.grantSupportAccess(id, session.user.id);
  }
}
