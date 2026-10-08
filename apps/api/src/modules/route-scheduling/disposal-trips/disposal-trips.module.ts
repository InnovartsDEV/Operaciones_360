import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit/audit.module';
import { FixedRoutesModule } from '../fixed-routes/fixed-routes.module';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { DisposalTripTicketService } from './application/disposal-trip-ticket.service';
import { DisposalTripsService } from './application/disposal-trips.service';
import { DISPOSAL_TRIP_REPOSITORY } from './domain/ports/disposal-trip.repository.port';
import { TICKET_RENDERER_PORT } from './domain/ports/ticket-renderer.port';
import { WeighingController } from './infrastructure/http/weighing.controller';
import { PdfkitTicketRenderer } from './infrastructure/pdf/pdfkit-ticket.renderer';
import { PrismaDisposalTripRepository } from './infrastructure/persistence/prisma-disposal-trip.repository';

@Module({
  imports: [FixedRoutesModule, VehiclesModule, AuditModule],
  controllers: [WeighingController],
  providers: [
    DisposalTripsService,
    DisposalTripTicketService,
    { provide: TICKET_RENDERER_PORT, useClass: PdfkitTicketRenderer },
    {
      provide: DISPOSAL_TRIP_REPOSITORY,
      useClass: PrismaDisposalTripRepository,
    },
  ],
  exports: [DisposalTripsService],
})
export class DisposalTripsModule {}
