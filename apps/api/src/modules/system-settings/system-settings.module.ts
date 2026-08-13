import { Module } from '@nestjs/common';
import { SystemSettingsController } from './infrastructure/http/system-settings.controller';
import { PublicSystemSettingsController } from './infrastructure/http/public-system-settings.controller';
import { SystemSettingsService } from './application/system-settings.service';

@Module({
  controllers: [SystemSettingsController, PublicSystemSettingsController],
  providers: [SystemSettingsService],
  exports: [SystemSettingsService],
})
export class SystemSettingsModule {}
