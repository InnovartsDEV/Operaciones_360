import { Controller, Get } from '@nestjs/common';
import { RequireActiveOrg, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { OrganizationFleetSettingsService } from '../../application/organization-fleet-settings.service';

@RequireActiveOrg()
@Controller('organization/fleet-settings')
export class OrganizationFleetSettingsController {
  constructor(private readonly service: OrganizationFleetSettingsService) {}

  @Get()
  find(@Session() session: UserSession) {
    return this.service.find(session.session.activeOrganizationId!);
  }
}
