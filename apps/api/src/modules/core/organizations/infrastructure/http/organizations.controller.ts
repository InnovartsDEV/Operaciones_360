import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { OrganizationsService } from '../../application/organizations.service';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';
import { OrganizationListQueryDto } from './dto/organization-list-query.dto';

@Roles(['superadmin'])
@CrossOrganization()
@Controller('admin/organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  findAll(@Query() query: OrganizationListQueryDto) {
    return this.organizationsService.findAll(query);
  }

  @Audited('OrganizationSupportAccess', { organizationParam: 'id' })
  @Post(':id/access')
  grantAccess(@Session() session: UserSession, @Param('id') id: string) {
    return this.organizationsService.grantSupportAccess(id, session.user.id);
  }
}
