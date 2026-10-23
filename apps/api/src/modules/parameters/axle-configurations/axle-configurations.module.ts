import { Module } from '@nestjs/common';
import { AxleConfigurationsController } from './infrastructure/http/axle-configurations.controller';
import { PrismaAxleConfigurationRepository } from './infrastructure/persistence/prisma-axle-configuration.repository';
import { AxleConfigurationsService } from './application/axle-configurations.service';
import { AXLE_CONFIGURATION_REPOSITORY } from './domain/ports/axle-configuration.repository.port';

@Module({
  controllers: [AxleConfigurationsController],
  providers: [
    AxleConfigurationsService,
    {
      provide: AXLE_CONFIGURATION_REPOSITORY,
      useClass: PrismaAxleConfigurationRepository,
    },
  ],
  exports: [AXLE_CONFIGURATION_REPOSITORY, AxleConfigurationsService],
})
export class AxleConfigurationsModule {}
