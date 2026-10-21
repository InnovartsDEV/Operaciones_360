import { Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { TarifasResiduoController } from './infrastructure/http/tarifas-residuo.controller';
import { TarifasVehiculoController } from './infrastructure/http/tarifas-vehiculo.controller';
import { ClientTarifasResiduoController } from './infrastructure/http/client-tarifas-residuo.controller';
import { ClientTarifasVehiculoController } from './infrastructure/http/client-tarifas-vehiculo.controller';
import { PrismaTarifaResiduoRepository } from './infrastructure/persistence/prisma-tarifa-residuo.repository';
import { PrismaTarifaVehiculoRepository } from './infrastructure/persistence/prisma-tarifa-vehiculo.repository';
import { TarifasResiduoService } from './application/tarifas-residuo.service';
import { TarifasVehiculoService } from './application/tarifas-vehiculo.service';
import { TARIFA_RESIDUO_REPOSITORY } from './domain/ports/tarifa-residuo.repository.port';
import { TARIFA_VEHICULO_REPOSITORY } from './domain/ports/tarifa-vehiculo.repository.port';

@Module({
  imports: [ClientsModule],
  controllers: [
    TarifasResiduoController,
    TarifasVehiculoController,
    ClientTarifasResiduoController,
    ClientTarifasVehiculoController,
  ],
  providers: [
    TarifasResiduoService,
    TarifasVehiculoService,
    {
      provide: TARIFA_RESIDUO_REPOSITORY,
      useClass: PrismaTarifaResiduoRepository,
    },
    {
      provide: TARIFA_VEHICULO_REPOSITORY,
      useClass: PrismaTarifaVehiculoRepository,
    },
  ],
  exports: [
    TARIFA_RESIDUO_REPOSITORY,
    TARIFA_VEHICULO_REPOSITORY,
    TarifasResiduoService,
    TarifasVehiculoService,
  ],
})
export class TariffsModule {}
