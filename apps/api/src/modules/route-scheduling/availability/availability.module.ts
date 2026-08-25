import { Module } from '@nestjs/common';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { FixedRoutesModule } from '../fixed-routes/fixed-routes.module';
import { VehicleAvailabilityService } from './application/vehicle-availability.service';

@Module({
  imports: [VehiclesModule, FixedRoutesModule],
  providers: [VehicleAvailabilityService],
  exports: [VehicleAvailabilityService],
})
export class AvailabilityModule {}
