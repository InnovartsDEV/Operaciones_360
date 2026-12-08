import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import {
  FileStorageService,
  MAX_DOCUMENT_SIZE_BYTES,
} from '../../../common/storage/file-storage.service';
import { DisposalTripsModule } from '../../yms/disposal-trips/disposal-trips.module';
import { FixedRoutesModule } from '../fixed-routes/fixed-routes.module';
import { ScheduledServicesModule } from '../scheduled-services/scheduled-services.module';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { WeighingSettingsModule } from '../../yms/weighing-settings/weighing-settings.module';
import { DriverPortalController } from './infrastructure/http/driver-portal.controller';
import { DriverPortalService } from './application/driver-portal.service';
import { ROUTE_DEPARTURE_REPOSITORY } from './domain/ports/route-departure.repository.port';
import { PrismaRouteDepartureRepository } from './infrastructure/persistence/prisma-route-departure.repository';
import { VEHICLE_DEPARTURE_REPOSITORY } from './domain/ports/vehicle-departure.repository.port';
import { PrismaVehicleDepartureRepository } from './infrastructure/persistence/prisma-vehicle-departure.repository';

@Module({
  imports: [
    FixedRoutesModule,
    DisposalTripsModule,
    ScheduledServicesModule,
    VehiclesModule,
    WeighingSettingsModule,
    FileStorageModule,
    MulterModule.registerAsync({
      imports: [FileStorageModule],
      inject: [FileStorageService],
      useFactory: (fileStorage: FileStorageService) => ({
        storage: fileStorage.storage(),
        limits: { fileSize: MAX_DOCUMENT_SIZE_BYTES },
      }),
    }),
  ],
  controllers: [DriverPortalController],
  providers: [
    DriverPortalService,
    {
      provide: ROUTE_DEPARTURE_REPOSITORY,
      useClass: PrismaRouteDepartureRepository,
    },
    {
      provide: VEHICLE_DEPARTURE_REPOSITORY,
      useClass: PrismaVehicleDepartureRepository,
    },
  ],
})
export class DriverPortalModule {}
