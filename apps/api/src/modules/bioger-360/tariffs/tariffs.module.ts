import { Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { ParametersModule } from '../../parameters/parameters.module';
import { TariffsController } from './infrastructure/http/tariffs.controller';
import { ClientTariffsController } from './infrastructure/http/client-tariffs.controller';
import { PrismaTariffRepository } from './infrastructure/persistence/prisma-tariff.repository';
import { TariffsService } from './application/tariffs.service';
import { TARIFF_REPOSITORY } from './domain/ports/tariff.repository.port';

@Module({
  imports: [ClientsModule, ParametersModule],
  controllers: [TariffsController, ClientTariffsController],
  providers: [
    TariffsService,
    { provide: TARIFF_REPOSITORY, useClass: PrismaTariffRepository },
  ],
  exports: [TARIFF_REPOSITORY, TariffsService],
})
export class TariffsModule {}
