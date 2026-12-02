import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { Roles } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { OrganizationFleetSettingsService } from '../../application/organization-fleet-settings.service';
import { UpdateFleetSettingsDto } from './dto/update-fleet-settings.dto';

@Roles(['superadmin'])
@Controller('admin/organizations/:id/fleet-settings')
export class AdminOrganizationFleetSettingsController {
  constructor(private readonly service: OrganizationFleetSettingsService) {}

  @Get()
  find(@Param('id') id: string) {
    return this.service.find(id);
  }

  @Audited('OrganizationFleetSettings', { organizationParam: 'id' })
  @Patch()
  update(@Param('id') id: string, @Body() dto: UpdateFleetSettingsDto) {
    return this.service.update(id, dto);
  }
}
