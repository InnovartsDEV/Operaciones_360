import { Body, Controller, Get, Patch } from '@nestjs/common';
import { Roles } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { SystemSettingsService } from '../../application/system-settings.service';
import { UpdateSystemSettingsDto } from './dto/update-system-settings.dto';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@Roles(['superadmin'])
@CrossOrganization()
@Controller('admin/system-settings')
export class SystemSettingsController {
  constructor(private readonly systemSettingsService: SystemSettingsService) {}

  @Get()
  get() {
    return this.systemSettingsService.get();
  }

  @Audited('SystemSettings')
  @Patch()
  update(@Body() dto: UpdateSystemSettingsDto) {
    return this.systemSettingsService.update(dto);
  }
}
