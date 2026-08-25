import { Module } from '@nestjs/common';
import { VehiclesModule } from './vehicles/vehicles.module';
import { FixedRoutesModule } from './fixed-routes/fixed-routes.module';
import { FleetsModule } from './fleets/fleets.module';

@Module({
  imports: [VehiclesModule, FixedRoutesModule, FleetsModule],
  exports: [VehiclesModule, FixedRoutesModule, FleetsModule],
})
export class RouteSchedulingModule {}
