import { Module } from '@nestjs/common';
import { OrganizationModulesService } from './application/organization-modules.service';
import { OrganizationFleetSettingsService } from './application/organization-fleet-settings.service';
import { OrganizationModulesController } from './infrastructure/http/organization-modules.controller';
import { AdminOrganizationModulesController } from './infrastructure/http/admin-organization-modules.controller';
import { OrganizationFleetSettingsController } from './infrastructure/http/organization-fleet-settings.controller';
import { AdminOrganizationFleetSettingsController } from './infrastructure/http/admin-organization-fleet-settings.controller';

@Module({
  controllers: [
    OrganizationModulesController,
    AdminOrganizationModulesController,
    OrganizationFleetSettingsController,
    AdminOrganizationFleetSettingsController,
  ],
  providers: [OrganizationModulesService, OrganizationFleetSettingsService],
  exports: [OrganizationModulesService, OrganizationFleetSettingsService],
})
export class OrganizationModulesModule {}
