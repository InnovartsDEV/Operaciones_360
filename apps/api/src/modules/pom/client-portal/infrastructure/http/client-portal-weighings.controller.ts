import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { contentDisposition } from '../../../../../common/http/content-disposition';
import { DisposalTripTicketQueryDto } from '../../../../yms/disposal-trips/infrastructure/http/dto/disposal-trip-ticket-query.dto';
import { ClientPortalWeighingsService } from '../../application/client-portal-weighings.service';
import { streamFile } from '../../../../../common/http/stream-file';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@Roles(['client'])
@CrossOrganization()
@Controller(['customer-portal/weighings', 'client-portal/weighings'])
export class ClientPortalWeighingsController {
  constructor(private readonly service: ClientPortalWeighingsService) {}

  @Get(':tripId')
  one(@Session() session: UserSession, @Param('tripId') tripId: string) {
    return this.service.getMyWeighing(session.user.id, tripId);
  }

  @SkipApiResponse()
  @Get(':tripId/ticket')
  async ticket(
    @Session() session: UserSession,
    @Param('tripId') tripId: string,
    @Query() query: DisposalTripTicketQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { ticketNumber, pdf } = await this.service.getMyTicket(
      session.user.id,
      tripId,
      query.stage,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': contentDisposition(
        'inline',
        `tiquete-${ticketNumber}.pdf`,
      ),
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(pdf);
  }

  @SkipApiResponse()
  @Get(':tripId/services/:serviceId/photos/:photoId')
  async photo(
    @Session() session: UserSession,
    @Param('tripId') tripId: string,
    @Param('serviceId') serviceId: string,
    @Param('photoId') photoId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { absolutePath, mimeType } = await this.service.getMyWeighingPhoto(
      session.user.id,
      tripId,
      serviceId,
      photoId,
    );
    res.set({ 'Content-Type': mimeType, 'Cache-Control': 'private' });
    return streamFile(absolutePath);
  }
}
