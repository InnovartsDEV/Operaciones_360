import { Global, Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { EXCLUSIVE_DEMAND_PORT } from '../../route-scheduling/domain/ports/exclusive-demand.port';
import { CLIENT_DIRECTORY_PORT } from '../../route-scheduling/domain/ports/client-directory.port';
import { VEHICLE_CAPACITY_PORT } from '../../route-scheduling/domain/ports/vehicle-capacity.port';
import { WasteRequestDemandAdapter } from './adapters/waste-request-demand.adapter';
import { ClientDirectoryAdapter } from './adapters/client-directory.adapter';
import { ParameterVehicleCapacityAdapter } from './adapters/parameter-vehicle-capacity.adapter';

/**
 * Binds the route-scheduling module's host ports (EXCLUSIVE_DEMAND_PORT,
 * CLIENT_DIRECTORY_PORT, VEHICLE_CAPACITY_PORT) to bioger-360 adapters.
 * Global so route-scheduling's providers (RouteScheduleService,
 * VehicleAvailabilityService) can resolve them without importing this
 * module directly — route-scheduling must never import bioger-360 code.
 */
@Global()
@Module({
  imports: [ClientsModule],
  providers: [
    { provide: EXCLUSIVE_DEMAND_PORT, useClass: WasteRequestDemandAdapter },
    { provide: CLIENT_DIRECTORY_PORT, useClass: ClientDirectoryAdapter },
    {
      provide: VEHICLE_CAPACITY_PORT,
      useClass: ParameterVehicleCapacityAdapter,
    },
  ],
  exports: [
    EXCLUSIVE_DEMAND_PORT,
    CLIENT_DIRECTORY_PORT,
    VEHICLE_CAPACITY_PORT,
  ],
})
export class SchedulingIntegrationModule {}
