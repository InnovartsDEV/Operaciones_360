import { Module } from '@nestjs/common';
import { CarteraCacheService } from './application/cartera-cache.service';
import { SiesaCoreModule } from './siesa-core.module';
import { CLIENT_CARTERA_PORT } from '../../tms/clients/domain/ports/client-cartera.port';

/**
 * Cache de cartera en Redis. Se publica aparte de `SiesaModule` para que el
 * módulo de clientes pueda consumirlo sin generar un ciclo de módulos.
 */
@Module({
  imports: [SiesaCoreModule],
  providers: [
    CarteraCacheService,
    { provide: CLIENT_CARTERA_PORT, useExisting: CarteraCacheService },
  ],
  exports: [CLIENT_CARTERA_PORT, CarteraCacheService],
})
export class CarteraCacheModule {}
