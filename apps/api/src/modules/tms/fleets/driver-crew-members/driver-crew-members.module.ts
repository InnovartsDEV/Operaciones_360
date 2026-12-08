import { Module } from '@nestjs/common';
import { DriversModule } from '../drivers/drivers.module';
import { DriverCrewMembersController } from './infrastructure/http/driver-crew-members.controller';
import { PrismaDriverCrewMemberRepository } from './infrastructure/persistence/prisma-driver-crew-member.repository';
import { DriverCrewMembersService } from './application/driver-crew-members.service';
import { DRIVER_CREW_MEMBER_REPOSITORY } from './domain/ports/driver-crew-member.repository.port';

@Module({
  imports: [DriversModule],
  controllers: [DriverCrewMembersController],
  providers: [
    DriverCrewMembersService,
    {
      provide: DRIVER_CREW_MEMBER_REPOSITORY,
      useClass: PrismaDriverCrewMemberRepository,
    },
  ],
  exports: [DRIVER_CREW_MEMBER_REPOSITORY, DriverCrewMembersService],
})
export class DriverCrewMembersModule {}
