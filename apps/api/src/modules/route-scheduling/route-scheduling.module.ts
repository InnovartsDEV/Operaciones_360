import { Module } from '@nestjs/common';
import { VehiclesModule } from './vehicles/vehicles.module';
import { FixedRoutesModule } from './fixed-routes/fixed-routes.module';
import { FleetsModule } from './fleets/fleets.module';
import { AvailabilityModule } from './availability/availability.module';

@Module({
  imports: [VehiclesModule, FixedRoutesModule, FleetsModule, AvailabilityModule],
  exports: [VehiclesModule, FixedRoutesModule, FleetsModule, AvailabilityModule],
})
export class RouteSchedulingModule {}
