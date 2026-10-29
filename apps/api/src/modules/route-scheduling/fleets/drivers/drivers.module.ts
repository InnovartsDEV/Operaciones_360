import { Module } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { DriversController } from './infrastructure/http/drivers.controller';
import { PrismaDriverRepository } from './infrastructure/persistence/prisma-driver.repository';
import { DriversService } from './application/drivers.service';
import { DriverPortalProvisioningService } from './application/driver-portal-provisioning.service';
import { DRIVER_REPOSITORY } from './domain/ports/driver.repository.port';

@Module({
  imports: [AuthModule],
  controllers: [DriversController],
  providers: [
    DriversService,
    DriverPortalProvisioningService,
    { provide: DRIVER_REPOSITORY, useClass: PrismaDriverRepository },
  ],
  exports: [DRIVER_REPOSITORY, DriversService],
})
export class DriversModule {}
