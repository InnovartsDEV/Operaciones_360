import { Controller, Get, Param, Post } from '@nestjs/common';
import { Roles } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { OrganizationReadinessService } from '../../application/organization-readiness.service';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@Roles(['superadmin'])
@CrossOrganization()
@Controller('admin/organizations/:id')
export class AdminOrganizationReadinessController {
  constructor(private readonly service: OrganizationReadinessService) {}

  @Get('readiness')
  find(@Param('id') id: string) {
    return this.service.find(id);
  }

  @Audited('OrganizationCatalogs', { organizationParam: 'id' })
  @Post('standard-catalogs')
  loadStandardCatalogs(@Param('id') id: string) {
    return this.service.loadStandardCatalogs(id);
  }
}
