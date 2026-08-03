import { Controller, Get, Param } from '@nestjs/common';
import { RequireActiveOrg, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { RolesService } from '../../application/roles.service';

// Read-only: role CRUD (create/update/delete custom roles) stays on
// better-auth's own /api/auth/organization/* endpoints (create-role,
// update-role, delete-role, auto-exposed by dynamicAccessControl) so its
// own validations (maximumRolesPerOrganization, etc.) aren't bypassed —
// same reasoning as the members module.
@RequireActiveOrg()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  findAll(@Session() session: UserSession) {
    return this.rolesService.findAll(session.session.activeOrganizationId!);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.rolesService.findOne(id, session.session.activeOrganizationId!);
  }
}
