import { Module } from '@nestjs/common';
import { VehiclesModule } from './vehicles/vehicles.module';
import { FixedRoutesModule } from './fixed-routes/fixed-routes.module';
import { FleetsModule } from './fleets/fleets.module';
import { AvailabilityModule } from './availability/availability.module';
import { ScheduledServicesModule } from './scheduled-services/scheduled-services.module';

@Module({
  imports: [
    VehiclesModule,
    FixedRoutesModule,
    FleetsModule,
    AvailabilityModule,
    ScheduledServicesModule,
  ],
  exports: [
    VehiclesModule,
    FixedRoutesModule,
    FleetsModule,
    AvailabilityModule,
    ScheduledServicesModule,
  ],
})
export class RouteSchedulingModule {}
