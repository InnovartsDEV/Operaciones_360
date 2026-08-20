import { Module } from '@nestjs/common';
import { UserPreferencesController } from './infrastructure/http/user-preferences.controller';
import { UserPreferencesService } from './application/user-preferences.service';

@Module({
  controllers: [UserPreferencesController],
  providers: [UserPreferencesService],
  exports: [UserPreferencesService],
})
export class UserPreferencesModule {}
