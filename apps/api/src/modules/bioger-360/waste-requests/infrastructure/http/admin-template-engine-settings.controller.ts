import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { Roles } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { TemplateEngineSettingsService } from '../template-engine/template-engine-settings.service';
import {
  ListTemplateEngineTemplatesDto,
  UpdateTemplateEngineSettingsDto,
} from './dto/template-engine-settings.dto';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@Roles(['superadmin'])
@CrossOrganization()
@Controller('admin/organizations/:id/integrations/template-engine')
export class AdminTemplateEngineSettingsController {
  constructor(private readonly settings: TemplateEngineSettingsService) {}

  @Get()
  find(@Param('id') id: string) {
    return this.settings.settings(id);
  }

  @Audited('OrganizationIntegration', { organizationParam: 'id' })
  @Put()
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTemplateEngineSettingsDto,
  ) {
    return this.settings.update(id, dto);
  }

  @Post('templates')
  listTemplates(
    @Param('id') id: string,
    @Body() dto: ListTemplateEngineTemplatesDto,
  ) {
    return this.settings.listAvailable(id, dto.apiKey);
  }

  @Post('test')
  test(@Param('id') id: string) {
    return this.settings.test(id);
  }
}
