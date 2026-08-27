import { Module } from '@nestjs/common';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { FixedRoutesModule } from '../fixed-routes/fixed-routes.module';
import { VehicleAvailabilityService } from './application/vehicle-availability.service';
import { VehicleAvailabilityController } from './infrastructure/http/vehicle-availability.controller';

@Module({
  imports: [VehiclesModule, FixedRoutesModule],
  controllers: [VehicleAvailabilityController],
  providers: [VehicleAvailabilityService],
  exports: [VehicleAvailabilityService],
})
export class AvailabilityModule {}
