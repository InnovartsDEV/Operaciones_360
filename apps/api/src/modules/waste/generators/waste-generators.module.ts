import { Module } from '@nestjs/common';
import { ClientGeneratorsModule } from '../../tms/fleets/client-generators/client-generators.module';
import { ClientGeneratorsController } from './client-generators.controller';

@Module({
  imports: [ClientGeneratorsModule],
  controllers: [ClientGeneratorsController],
})
export class WasteGeneratorsModule {}
