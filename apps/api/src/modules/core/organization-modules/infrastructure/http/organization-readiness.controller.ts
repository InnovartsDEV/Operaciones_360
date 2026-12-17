import { Controller, Get } from '@nestjs/common';
import { RequireActiveOrg, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { OrganizationReadinessService } from '../../application/organization-readiness.service';

@RequireActiveOrg()
@Controller('organization/readiness')
export class OrganizationReadinessController {
  constructor(private readonly service: OrganizationReadinessService) {}

  @Get()
  find(@Session() session: UserSession) {
    return this.service.find(session.session.activeOrganizationId!);
  }
}
