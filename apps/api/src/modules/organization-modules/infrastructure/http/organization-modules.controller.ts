import { Controller, Get } from '@nestjs/common';
import { RequireActiveOrg, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { OrganizationModulesService } from '../../application/organization-modules.service';

@RequireActiveOrg()
@Controller('organization/modules')
export class OrganizationModulesController {
  constructor(private readonly service: OrganizationModulesService) {}

  @Get()
  find(@Session() session: UserSession) {
    return this.service.find(session.session.activeOrganizationId!);
  }
}
