import { Module } from '@nestjs/common';
import { OrganizationSettingsService } from './application/organization-settings.service';
import { OrganizationSettingsController } from './infrastructure/http/organization-settings.controller';
import { PermissionsModule } from '../permissions/permissions.module';

@Module({
  imports: [PermissionsModule],
  controllers: [OrganizationSettingsController],
  providers: [OrganizationSettingsService],
  exports: [OrganizationSettingsService],
})
export class OrganizationSettingsModule {}
