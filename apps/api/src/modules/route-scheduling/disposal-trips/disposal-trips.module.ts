import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit/audit.module';
import { FixedRoutesModule } from '../fixed-routes/fixed-routes.module';
import { DisposalTripsService } from './application/disposal-trips.service';
import { DISPOSAL_TRIP_REPOSITORY } from './domain/ports/disposal-trip.repository.port';
import { WeighingController } from './infrastructure/http/weighing.controller';
import { PrismaDisposalTripRepository } from './infrastructure/persistence/prisma-disposal-trip.repository';

@Module({
  imports: [FixedRoutesModule, AuditModule],
  controllers: [WeighingController],
  providers: [
    DisposalTripsService,
    {
      provide: DISPOSAL_TRIP_REPOSITORY,
      useClass: PrismaDisposalTripRepository,
    },
  ],
  exports: [DisposalTripsService],
})
export class DisposalTripsModule {}
