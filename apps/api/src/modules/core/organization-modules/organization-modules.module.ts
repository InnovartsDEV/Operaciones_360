import { Module } from '@nestjs/common';
import { OrganizationModulesService } from './application/organization-modules.service';
import { OrganizationReadinessService } from './application/organization-readiness.service';
import { OrganizationModulesController } from './infrastructure/http/organization-modules.controller';
import { AdminOrganizationModulesController } from './infrastructure/http/admin-organization-modules.controller';
import { OrganizationReadinessController } from './infrastructure/http/organization-readiness.controller';
import { AdminOrganizationReadinessController } from './infrastructure/http/admin-organization-readiness.controller';

@Module({
  controllers: [
    OrganizationModulesController,
    AdminOrganizationModulesController,
    OrganizationReadinessController,
    AdminOrganizationReadinessController,
  ],
  providers: [OrganizationModulesService, OrganizationReadinessService],
  exports: [OrganizationModulesService],
})
export class OrganizationModulesModule {}
