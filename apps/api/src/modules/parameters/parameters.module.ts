import { Module } from '@nestjs/common';
import { ParameterTypesController } from './infrastructure/http/parameter-types.controller';
import { ParametersController } from './infrastructure/http/parameters.controller';
import { PrismaParameterRepository } from './infrastructure/persistence/prisma-parameter.repository';
import { PrismaParameterTypeRepository } from './infrastructure/persistence/prisma-parameter-type.repository';
import { ParameterTypesService } from './application/parameter-types.service';
import { ParametersService } from './application/parameters.service';
import { PARAMETER_REPOSITORY } from './domain/ports/parameter.repository.port';
import { PARAMETER_TYPE_REPOSITORY } from './domain/ports/parameter-type.repository.port';

@Module({
  controllers: [ParameterTypesController, ParametersController],
  providers: [
    ParameterTypesService,
    ParametersService,
    { provide: PARAMETER_REPOSITORY, useClass: PrismaParameterRepository },
    {
      provide: PARAMETER_TYPE_REPOSITORY,
      useClass: PrismaParameterTypeRepository,
    },
  ],
  exports: [ParametersService, ParameterTypesService],
})
export class ParametersModule {}
