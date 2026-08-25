import { Module } from '@nestjs/common';
import { DriversController } from './infrastructure/http/drivers.controller';
import { PrismaDriverRepository } from './infrastructure/persistence/prisma-driver.repository';
import { DriversService } from './application/drivers.service';
import { DRIVER_REPOSITORY } from './domain/ports/driver.repository.port';

@Module({
  controllers: [DriversController],
  providers: [
    DriversService,
    { provide: DRIVER_REPOSITORY, useClass: PrismaDriverRepository },
  ],
  exports: [DRIVER_REPOSITORY, DriversService],
})
export class DriversModule {}
