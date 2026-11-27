import { forwardRef, Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { WasteRequestsModule } from '../waste-requests/waste-requests.module';
import { SiesaController } from './infrastructure/http/siesa.controller';
import { SiesaCoreModule } from './siesa-core.module';
import { CarteraCacheModule } from './cartera-cache.module';
import { SiesaClientsSyncService } from './application/siesa-clients-sync.service';
import { SiesaClientsSyncScheduler } from './application/siesa-clients-sync.scheduler';
import { SiesaAccountStatementService } from './application/siesa-account-statement.service';

@Module({
  imports: [
    SiesaCoreModule,
    CarteraCacheModule,
    ClientsModule,
    forwardRef(() => WasteRequestsModule),
  ],
  controllers: [SiesaController],
  providers: [
    SiesaClientsSyncService,
    SiesaClientsSyncScheduler,
    SiesaAccountStatementService,
  ],
  // SiesaSyncHealthService (integración opcional por organización) llega por SiesaCoreModule.
  exports: [SiesaCoreModule, CarteraCacheModule, SiesaClientsSyncService],
})
export class SiesaModule {}
