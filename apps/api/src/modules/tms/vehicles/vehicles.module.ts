import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import {
  FileStorageService,
  MAX_DOCUMENT_SIZE_BYTES,
} from '../../../common/storage/file-storage.service';
import { VehiclesController } from './infrastructure/http/vehicles.controller';
import { PrismaVehicleRepository } from './infrastructure/persistence/prisma-vehicle.repository';
import { VehiclesService } from './application/vehicles.service';
import { VehicleDocumentsService } from './application/vehicle-documents.service';
import { VEHICLE_REPOSITORY } from './domain/ports/vehicle.repository.port';
import { VEHICLE_TECHNICAL_SHEET_REPOSITORY } from './domain/ports/vehicle-technical-sheet.repository.port';
import { PrismaVehicleTechnicalSheetRepository } from './infrastructure/persistence/prisma-vehicle-technical-sheet.repository';
import { VehicleTechnicalSheetService } from './application/vehicle-technical-sheet.service';
import { VehicleCatalogsService } from './application/vehicle-catalogs.service';
import { VehicleDocumentCatalogService } from './application/vehicle-document-catalog.service';
import { ParametersModule } from '../../core/parameters/parameters.module';
import { AxleConfigurationsModule } from '../axle-configurations/axle-configurations.module';

@Module({
  imports: [
    FileStorageModule,
    ParametersModule,
    AxleConfigurationsModule,
    MulterModule.registerAsync({
      imports: [FileStorageModule],
      inject: [FileStorageService],
      useFactory: (fileStorage: FileStorageService) => ({
        storage: fileStorage.storage(),
        limits: { fileSize: MAX_DOCUMENT_SIZE_BYTES },
      }),
    }),
  ],
  controllers: [VehiclesController],
  providers: [
    VehiclesService,
    VehicleDocumentsService,
    VehicleTechnicalSheetService,
    VehicleCatalogsService,
    VehicleDocumentCatalogService,
    { provide: VEHICLE_REPOSITORY, useClass: PrismaVehicleRepository },
    {
      provide: VEHICLE_TECHNICAL_SHEET_REPOSITORY,
      useClass: PrismaVehicleTechnicalSheetRepository,
    },
  ],
  exports: [VEHICLE_REPOSITORY, VehiclesService, VehicleDocumentsService],
})
export class VehiclesModule {}
