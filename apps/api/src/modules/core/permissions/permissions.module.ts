import { Module } from '@nestjs/common';
import { PermissionsController } from './infrastructure/http/permissions.controller';
import { PermissionsService } from './application/permissions.service';

@Module({
  controllers: [PermissionsController],
  providers: [PermissionsService],
  exports: [PermissionsService],
})
export class PermissionsModule {}
