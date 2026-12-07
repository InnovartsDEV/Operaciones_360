import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  OrgRoles,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { OrganizationBrandingService } from '../../application/organization-branding.service';
import { UpdateOrganizationBrandingDto } from './dto/update-organization-branding.dto';

@RequireActiveOrg()
@Controller('organization/branding')
export class OrganizationBrandingController {
  constructor(
    private readonly organizationBrandingService: OrganizationBrandingService,
  ) {}

  @Get()
  find(@Session() session: UserSession) {
    return this.organizationBrandingService.find(
      session.session.activeOrganizationId!,
    );
  }

  @Audited('OrganizationBranding')
  @OrgRoles(['admin'])
  @Patch()
  update(
    @Session() session: UserSession,
    @Body() dto: UpdateOrganizationBrandingDto,
  ) {
    return this.organizationBrandingService.update(
      session.session.activeOrganizationId!,
      dto,
    );
  }
}
