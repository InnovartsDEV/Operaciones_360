import { Module } from '@nestjs/common';
import { ClientGeneratorsService } from './application/client-generators.service';

@Module({
  providers: [ClientGeneratorsService],
  exports: [ClientGeneratorsService],
})
export class ClientGeneratorsModule {}
