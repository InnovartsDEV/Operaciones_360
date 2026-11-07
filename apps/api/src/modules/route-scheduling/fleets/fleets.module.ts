import { Module } from '@nestjs/common';
import { DriversModule } from './drivers/drivers.module';
import { DriverCrewMembersModule } from './driver-crew-members/driver-crew-members.module';
import { TransportationCompaniesModule } from './transportation-companies/transportation-companies.module';
import { ClientFleetModule } from './client-fleet/client-fleet.module';
import { ClientGeneratorsModule } from './client-generators/client-generators.module';
import { VehicleAssignmentsModule } from './vehicle-assignments/vehicle-assignments.module';

@Module({
  imports: [
    DriversModule,
    DriverCrewMembersModule,
    TransportationCompaniesModule,
    VehicleAssignmentsModule,
    ClientFleetModule,
    ClientGeneratorsModule,
  ],
  exports: [
    DriversModule,
    DriverCrewMembersModule,
    TransportationCompaniesModule,
    VehicleAssignmentsModule,
    ClientFleetModule,
    ClientGeneratorsModule,
  ],
})
export class FleetsModule {}
