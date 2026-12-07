import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { Roles } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { OrganizationModulesService } from '../../application/organization-modules.service';
import { UpdateOrganizationModulesDto } from './dto/update-organization-modules.dto';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@Roles(['superadmin'])
@CrossOrganization()
@Controller('admin/organizations/:id/modules')
export class AdminOrganizationModulesController {
  constructor(private readonly service: OrganizationModulesService) {}

  @Get()
  find(@Param('id') id: string) {
    return this.service.find(id);
  }

  @Audited('OrganizationModules', { organizationParam: 'id' })
  @Put()
  replace(@Param('id') id: string, @Body() dto: UpdateOrganizationModulesDto) {
    return this.service.replace(id, dto.modules);
  }
}
