import { Module } from '@nestjs/common';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { FixedRoutesModule } from '../fixed-routes/fixed-routes.module';
import { AvailabilityModule } from '../availability/availability.module';
import { ScheduledServicesService } from './application/scheduled-services.service';

@Module({
  imports: [VehiclesModule, FixedRoutesModule, AvailabilityModule],
  providers: [ScheduledServicesService],
  exports: [ScheduledServicesService],
})
export class ScheduledServicesModule {}
