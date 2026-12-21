import { Global, Module } from '@nestjs/common';
import { TICKET_PREVIEW_PORT } from '../../core/organization-settings/domain/ports/ticket-preview.port';
import { DisposalTripTicketPreviewService } from './application/disposal-trip-ticket-preview.service';
import { TICKET_RENDERER_PORT } from './domain/ports/ticket-renderer.port';
import { PdfkitTicketRenderer } from './infrastructure/pdf/pdfkit-ticket.renderer';

@Global()
@Module({
  providers: [
    PdfkitTicketRenderer,
    { provide: TICKET_RENDERER_PORT, useExisting: PdfkitTicketRenderer },
    DisposalTripTicketPreviewService,
    {
      provide: TICKET_PREVIEW_PORT,
      useExisting: DisposalTripTicketPreviewService,
    },
  ],
  exports: [TICKET_PREVIEW_PORT],
})
export class TicketPreviewModule {}
