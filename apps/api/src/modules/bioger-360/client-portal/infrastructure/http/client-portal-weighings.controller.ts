import { createReadStream } from 'fs';
import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { ClientPortalWeighingsService } from '../../application/client-portal-weighings.service';

@Roles(['client'])
@Controller('client-portal/weighings')
export class ClientPortalWeighingsController {
  constructor(private readonly service: ClientPortalWeighingsService) {}

  @Get(':tripId')
  one(@Session() session: UserSession, @Param('tripId') tripId: string) {
    return this.service.getMyWeighing(session.user.id, tripId);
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
    return new StreamableFile(createReadStream(absolutePath));
  }
}
