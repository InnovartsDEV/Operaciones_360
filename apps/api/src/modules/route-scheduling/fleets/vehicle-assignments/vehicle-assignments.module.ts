import { Module } from '@nestjs/common';
import { DriversModule } from '../drivers/drivers.module';
import { VehiclesModule } from '../../vehicles/vehicles.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { VehicleAssignmentsController } from './infrastructure/http/vehicle-assignments.controller';
import { PrismaVehicleAssignmentRepository } from './infrastructure/persistence/prisma-vehicle-assignment.repository';
import { VehicleAssignmentsService } from './application/vehicle-assignments.service';
import { VEHICLE_ASSIGNMENT_REPOSITORY } from './domain/ports/vehicle-assignment.repository.port';

@Module({
  imports: [DriversModule, VehiclesModule, NotificationsModule],
  controllers: [VehicleAssignmentsController],
  providers: [
    VehicleAssignmentsService,
    {
      provide: VEHICLE_ASSIGNMENT_REPOSITORY,
      useClass: PrismaVehicleAssignmentRepository,
    },
  ],
  exports: [VEHICLE_ASSIGNMENT_REPOSITORY, VehicleAssignmentsService],
})
export class VehicleAssignmentsModule {}
