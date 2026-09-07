import { Module } from '@nestjs/common';
import { VehiclesModule } from './vehicles/vehicles.module';
import { FixedRoutesModule } from './fixed-routes/fixed-routes.module';
import { FleetsModule } from './fleets/fleets.module';
import { AvailabilityModule } from './availability/availability.module';
import { ScheduledServicesModule } from './scheduled-services/scheduled-services.module';
import { NotificationsModule } from './notifications/notifications.module';

@Module({
  imports: [
    VehiclesModule,
    FixedRoutesModule,
    FleetsModule,
    AvailabilityModule,
    ScheduledServicesModule,
    NotificationsModule,
  ],
  exports: [
    VehiclesModule,
    FixedRoutesModule,
    FleetsModule,
    AvailabilityModule,
    ScheduledServicesModule,
    NotificationsModule,
  ],
})
export class RouteSchedulingModule {}
