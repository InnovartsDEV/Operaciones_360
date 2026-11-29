import { Module } from '@nestjs/common';
import { OrganizationModulesService } from './application/organization-modules.service';
import { OrganizationModulesController } from './infrastructure/http/organization-modules.controller';
import { AdminOrganizationModulesController } from './infrastructure/http/admin-organization-modules.controller';

@Module({
  controllers: [
    OrganizationModulesController,
    AdminOrganizationModulesController,
  ],
  providers: [OrganizationModulesService],
  exports: [OrganizationModulesService],
})
export class OrganizationModulesModule {}
