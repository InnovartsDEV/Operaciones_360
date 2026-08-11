import { Module } from '@nestjs/common';
import { OrganizationBrandingController } from './infrastructure/http/organization-branding.controller';
import { OrganizationBrandingService } from './application/organization-branding.service';

@Module({
  controllers: [OrganizationBrandingController],
  providers: [OrganizationBrandingService],
  exports: [OrganizationBrandingService],
})
export class OrganizationBrandingModule {}
