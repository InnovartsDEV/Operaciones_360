import { Module } from '@nestjs/common';
import { AuditModule } from '../../core/audit/audit.module';
import { WeighingSettingsService } from './application/weighing-settings.service';
import { WeighingSettingsController } from './infrastructure/http/weighing-settings.controller';

@Module({
  imports: [AuditModule],
  controllers: [WeighingSettingsController],
  providers: [WeighingSettingsService],
  exports: [WeighingSettingsService],
})
export class WeighingSettingsModule {}
