import { Module } from '@nestjs/common';
import { ClientFleetService } from './application/client-fleet.service';

@Module({
  providers: [ClientFleetService],
  exports: [ClientFleetService],
})
export class ClientFleetModule {}
