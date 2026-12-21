import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  FileFieldsInterceptor,
  FileInterceptor,
} from '@nestjs/platform-express';
import { DRIVER_COLLECTION_PHOTO_MAX_COUNT } from '@repo/shared';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { contentDisposition } from '../../../../../common/http/content-disposition';
import { DriverPortalService } from '../../application/driver-portal.service';
import { DriverAdvanceServiceDto } from './dto/driver-advance-service.dto';
import { DriverConfirmUnloadDto } from './dto/driver-confirm-unload.dto';
import { VehicleDepartureDto } from './dto/vehicle-departure.dto';
import { DriverHistoryQueryDto } from './dto/driver-history-query.dto';
import { StartRouteDto } from './dto/start-route.dto';
import { streamFile } from '../../../../../common/http/stream-file';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@Roles(['driver'])
@CrossOrganization()
@Controller('driver-portal')
export class DriverPortalController {
  constructor(private readonly service: DriverPortalService) {}

  @Get('profile')
  profile(@Session() session: UserSession) {
    return this.service.getProfile(session.user.id);
  }

  @Get('services/today')
  today(@Session() session: UserSession) {
    return this.service.getTodayServices(session.user.id);
  }

  @Get('services/upcoming')
  upcoming(@Session() session: UserSession) {
    return this.service.getUpcomingAdHocServices(session.user.id);
  }

  @Get('disposal')
  disposal(@Session() session: UserSession) {
    return this.service.getDisposal(session.user.id);
  }

  @Post('disposal/:tripId/unload')
  confirmUnload(
    @Session() session: UserSession,
    @Param('tripId') tripId: string,
    @Body() body: DriverConfirmUnloadDto,
  ) {
    return this.service.confirmUnload(session.user.id, tripId, body);
  }

  @Get('routes')
  routes(@Session() session: UserSession) {
    return this.service.getRoutes(session.user.id);
  }

  @Get('routes/:id')
  routeDetail(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.getRouteDetail(session.user.id, id);
  }

  @Post('routes/:id/start')
  startRoute(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() body: StartRouteDto,
  ) {
    return this.service.startRoute(session.user.id, id, body);
  }

  @Get('vehicle/departures')
  vehicleDepartures(@Session() session: UserSession) {
    return this.service.getVehicleDepartures(session.user.id);
  }

  @Post('vehicle/:vehicleId/departure')
  registerVehicleDeparture(
    @Session() session: UserSession,
    @Param('vehicleId') vehicleId: string,
    @Body() body: VehicleDepartureDto,
  ) {
    return this.service.registerVehicleDeparture(
      session.user.id,
      vehicleId,
      body,
    );
  }

  @Get('vehicle')
  vehicle(@Session() session: UserSession) {
    return this.service.getVehicle(session.user.id);
  }

  @Post('vehicle/documents/:type')
  @UseInterceptors(FileInterceptor('file'))
  uploadVehicleDocument(
    @Session() session: UserSession,
    @Param('type') type: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: { expiresAt?: unknown },
  ) {
    return this.service.uploadVehicleDocument(
      session.user.id,
      type,
      file,
      body?.expiresAt,
    );
  }

  @SkipApiResponse()
  @Get('vehicle/documents/:type/file')
  async vehicleDocumentFile(
    @Session() session: UserSession,
    @Param('type') type: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { absolutePath, mimeType, fileName } =
      await this.service.getVehicleDocumentFile(session.user.id, type);
    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': contentDisposition('inline', fileName),
    });
    return streamFile(absolutePath);
  }

  @Get('services/:id')
  serviceDetail(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.getServiceDetail(session.user.id, id);
  }

  @Get('services/:id/waste-types')
  serviceWasteTypes(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.getServiceWasteTypes(session.user.id, id);
  }

  @Post('services/:id/advance')
  advance(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() body: DriverAdvanceServiceDto,
  ) {
    return this.service.advanceService(session.user.id, id, body);
  }

  @Post('services/:id/collection')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'photos', maxCount: DRIVER_COLLECTION_PHOTO_MAX_COUNT + 1 },
      { name: 'signature', maxCount: 1 },
    ]),
  )
  collection(
    @Session() session: UserSession,
    @Param('id') id: string,
    @UploadedFiles()
    files:
      | {
          photos?: Express.Multer.File[];
          signature?: Express.Multer.File[];
        }
      | undefined,
    @Body()
    body: {
      manifestNumber?: unknown;
      discharges?: unknown;
      receivedByName?: unknown;
      receivedByDocument?: unknown;
      occurredAt?: unknown;
    },
  ) {
    return this.service.recordCollection(
      session.user.id,
      id,
      {
        manifestNumber: body.manifestNumber,
        discharges: body.discharges,
        receivedByName: body.receivedByName,
        receivedByDocument: body.receivedByDocument,
        occurredAt: body.occurredAt,
      },
      files?.photos,
      files?.signature?.[0],
    );
  }

  @SkipApiResponse()
  @Get('services/:id/collection/photos/:photoId')
  async collectionPhoto(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('photoId') photoId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { absolutePath, mimeType } = await this.service.getCollectionPhoto(
      session.user.id,
      id,
      photoId,
    );
    res.set({ 'Content-Type': mimeType });
    return streamFile(absolutePath);
  }

  @Get('waste-types')
  wasteTypes(@Session() session: UserSession) {
    return this.service.getWasteTypes(session.user.id);
  }

  @Get('measurement-units')
  measurementUnits(@Session() session: UserSession) {
    return this.service.getMeasurementUnits(session.user.id);
  }

  @Get('history')
  history(
    @Session() session: UserSession,
    @Query() query: DriverHistoryQueryDto,
  ) {
    return this.service.getHistory(session.user.id, query);
  }

  @Get('notifications')
  notifications(@Session() session: UserSession) {
    return this.service.getNotifications(session.user.id);
  }

  @Get('support')
  support(@Session() session: UserSession) {
    return this.service.getSupport(session.user.id);
  }
}
