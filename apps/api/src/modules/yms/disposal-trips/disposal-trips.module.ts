import { Module } from '@nestjs/common';
import { AuditModule } from '../../core/audit/audit.module';
import { FixedRoutesModule } from '../../tms/fixed-routes/fixed-routes.module';
import { VehiclesModule } from '../../tms/vehicles/vehicles.module';
import { ScheduledServicesModule } from '../../tms/scheduled-services/scheduled-services.module';
import { ClientGeneratorsModule } from '../../tms/fleets/client-generators/client-generators.module';
import { TripEvidenceService } from './application/trip-evidence.service';
import { ClientTripSummaryService } from './application/client-trip-summary.service';
import { DisposalTripExportService } from './application/disposal-trip-export.service';
import { DisposalTripTicketService } from './application/disposal-trip-ticket.service';
import { DisposalTripsService } from './application/disposal-trips.service';
import { PlateLookupService } from './application/plate-lookup.service';
import { DISPOSAL_TRIP_EXPORT_RENDERER_PORT } from './domain/ports/disposal-trip-export-renderer.port';
import { DISPOSAL_TRIP_REPOSITORY } from './domain/ports/disposal-trip.repository.port';
import { TICKET_RENDERER_PORT } from './domain/ports/ticket-renderer.port';
import { ExceljsDisposalTripExportRenderer } from './infrastructure/export/exceljs-disposal-trip-export.renderer';
import { WeighingController } from './infrastructure/http/weighing.controller';
import { PdfkitTicketRenderer } from './infrastructure/pdf/pdfkit-ticket.renderer';
import { PrismaDisposalTripRepository } from './infrastructure/persistence/prisma-disposal-trip.repository';

@Module({
  imports: [
    FixedRoutesModule,
    VehiclesModule,
    AuditModule,
    ScheduledServicesModule,
    ClientGeneratorsModule,
  ],
  controllers: [WeighingController],
  providers: [
    DisposalTripsService,
    TripEvidenceService,
    ClientTripSummaryService,
    PlateLookupService,
    DisposalTripTicketService,
    DisposalTripExportService,
    { provide: TICKET_RENDERER_PORT, useClass: PdfkitTicketRenderer },
    {
      provide: DISPOSAL_TRIP_EXPORT_RENDERER_PORT,
      useClass: ExceljsDisposalTripExportRenderer,
    },
    {
      provide: DISPOSAL_TRIP_REPOSITORY,
      useClass: PrismaDisposalTripRepository,
    },
  ],
  exports: [DisposalTripsService, ClientTripSummaryService],
})
export class DisposalTripsModule {}
