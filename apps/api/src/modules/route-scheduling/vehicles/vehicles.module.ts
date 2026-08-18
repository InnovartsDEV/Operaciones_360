import { Module } from '@nestjs/common';
import { VehiclesController } from './infrastructure/http/vehicles.controller';
import { PrismaVehicleRepository } from './infrastructure/persistence/prisma-vehicle.repository';
import { VehiclesService } from './application/vehicles.service';
import { VEHICLE_REPOSITORY } from './domain/ports/vehicle.repository.port';

@Module({
  controllers: [VehiclesController],
  providers: [
    VehiclesService,
    { provide: VEHICLE_REPOSITORY, useClass: PrismaVehicleRepository },
  ],
  exports: [VEHICLE_REPOSITORY, VehiclesService],
})
export class VehiclesModule {}
