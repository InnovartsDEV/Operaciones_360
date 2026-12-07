import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import {
  FileStorageService,
  MAX_DOCUMENT_SIZE_BYTES,
} from '../../../common/storage/file-storage.service';
import { ParameterTypesController } from './infrastructure/http/parameter-types.controller';
import { ParametersController } from './infrastructure/http/parameters.controller';
import { PublicParameterFilesController } from './infrastructure/http/public-parameter-files.controller';
import { PrismaParameterRepository } from './infrastructure/persistence/prisma-parameter.repository';
import { PrismaParameterTypeRepository } from './infrastructure/persistence/prisma-parameter-type.repository';
import { ParameterTypesService } from './application/parameter-types.service';
import { ParametersService } from './application/parameters.service';
import { ParameterAttributeFilesService } from './application/parameter-attribute-files.service';
import { PublicParameterFilesService } from './application/public-parameter-files.service';
import { PARAMETER_REPOSITORY } from './domain/ports/parameter.repository.port';
import { PARAMETER_TYPE_REPOSITORY } from './domain/ports/parameter-type.repository.port';

@Module({
  imports: [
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
  controllers: [
    ParameterTypesController,
    ParametersController,
    PublicParameterFilesController,
  ],
  providers: [
    ParameterTypesService,
    ParametersService,
    ParameterAttributeFilesService,
    PublicParameterFilesService,
    { provide: PARAMETER_REPOSITORY, useClass: PrismaParameterRepository },
    {
      provide: PARAMETER_TYPE_REPOSITORY,
      useClass: PrismaParameterTypeRepository,
    },
  ],
  exports: [ParametersService, ParameterTypesService],
})
export class ParametersModule {}
