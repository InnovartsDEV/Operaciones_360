import { Module } from '@nestjs/common';
import { VehiclesModule } from './vehicles/vehicles.module';
import { FixedRoutesModule } from './fixed-routes/fixed-routes.module';
import { FleetsModule } from './fleets/fleets.module';
import { AvailabilityModule } from './availability/availability.module';
import { ScheduledServicesModule } from './scheduled-services/scheduled-services.module';
import { NotificationsModule } from './notifications/notifications.module';
import { DriverPortalModule } from './driver-portal/driver-portal.module';
import { DisposalTripsModule } from '../yms/disposal-trips/disposal-trips.module';
import { WeighingSettingsModule } from '../yms/weighing-settings/weighing-settings.module';

@Module({
  imports: [
    VehiclesModule,
    FixedRoutesModule,
    FleetsModule,
    AvailabilityModule,
    ScheduledServicesModule,
    NotificationsModule,
    DriverPortalModule,
    DisposalTripsModule,
    WeighingSettingsModule,
  ],
  exports: [
    VehiclesModule,
    FixedRoutesModule,
    FleetsModule,
    AvailabilityModule,
    ScheduledServicesModule,
    NotificationsModule,
    DisposalTripsModule,
  ],
})
export class RouteSchedulingModule {}
