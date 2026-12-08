import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { Roles } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { SiesaConfigService } from './siesa-config.service';
import { UpdateSiesaSettingsDto } from './dto/update-siesa-settings.dto';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@Roles(['superadmin'])
@CrossOrganization()
@Controller('admin/organizations/:id/integrations/siesa')
export class AdminSiesaSettingsController {
  constructor(private readonly siesaConfig: SiesaConfigService) {}

  @Get()
  find(@Param('id') id: string) {
    return this.siesaConfig.settings(id);
  }

  @Audited('OrganizationIntegration', { organizationParam: 'id' })
  @Put()
  update(@Param('id') id: string, @Body() dto: UpdateSiesaSettingsDto) {
    return this.siesaConfig.update(id, dto);
  }
}
