import { Module } from '@nestjs/common';
import { DriversModule } from './drivers/drivers.module';
import { TransportationCompaniesModule } from './transportation-companies/transportation-companies.module';
import { VehicleAssignmentsModule } from './vehicle-assignments/vehicle-assignments.module';

@Module({
  imports: [
    DriversModule,
    TransportationCompaniesModule,
    VehicleAssignmentsModule,
  ],
  exports: [
    DriversModule,
    TransportationCompaniesModule,
    VehicleAssignmentsModule,
  ],
})
export class FleetsModule {}
