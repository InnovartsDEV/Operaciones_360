import { Module } from '@nestjs/common';
import { VehiclesModule } from './vehicles/vehicles.module';
import { FixedRoutesModule } from './fixed-routes/fixed-routes.module';

@Module({
  imports: [VehiclesModule, FixedRoutesModule],
  exports: [VehiclesModule, FixedRoutesModule],
})
export class RouteSchedulingModule {}
