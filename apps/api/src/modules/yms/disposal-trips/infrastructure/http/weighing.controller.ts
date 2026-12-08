import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { contentDisposition } from '../../../../../common/http/content-disposition';
import { DisposalTripExportService } from '../../application/disposal-trip-export.service';
import { DisposalTripTicketService } from '../../application/disposal-trip-ticket.service';
import { DisposalTripsService } from '../../application/disposal-trips.service';
import { PlateLookupService } from '../../application/plate-lookup.service';
import { TripEvidenceService } from '../../application/trip-evidence.service';
import { PlateLookupQueryDto } from './dto/plate-lookup-query.dto';
import { DisposalTripExportQueryDto } from './dto/disposal-trip-export-query.dto';
import { DisposalTripListQueryDto } from './dto/disposal-trip-list-query.dto';
import { DisposalTripTicketQueryDto } from './dto/disposal-trip-ticket-query.dto';
import { RegisterEntryDto } from './dto/register-entry.dto';
import { RegisterClientArrivalDto } from './dto/register-client-arrival.dto';
import { RegisterExitDto } from './dto/register-exit.dto';
import { CreateWeighingGeneratorDto } from './dto/create-weighing-generator.dto';
import { AdjustAllocationDto } from './dto/adjust-allocation.dto';
import { ClientWasteTypesQueryDto } from '../../../../tms/scheduled-services/infrastructure/http/dto/client-waste-types-query.dto';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';
import { streamFile } from '../../../../../common/http/stream-file';

@RequireActiveOrg()
@RequiresModule('WEIGHING')
@Controller(['weighings', 'weighing'])
export class WeighingController {
  constructor(
    private readonly disposalTripsService: DisposalTripsService,
    private readonly plateLookupService: PlateLookupService,
    private readonly ticketService: DisposalTripTicketService,
    private readonly exportService: DisposalTripExportService,
    private readonly tripEvidenceService: TripEvidenceService,
  ) {}

  @MemberHasPermission({ permissions: { weighing: ['read'] } })
  @Get('trips')
  list(
    @Session() session: UserSession,
    @Query() query: DisposalTripListQueryDto,
  ) {
    return this.disposalTripsService.list(
      session.session.activeOrganizationId!,
      query,
    );
  }

  @MemberHasPermission({ permissions: { weighing: ['read'] } })
  @SkipApiResponse()
  @Get('trips/export')
  async export(
    @Session() session: UserSession,
    @Query() query: DisposalTripExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { filename, buffer, rowCount } = await this.exportService.generate(
      session.session.activeOrganizationId!,
      query,
    );
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': contentDisposition('attachment', filename),
      'Cache-Control': 'no-store',
      'X-Export-Rows': String(rowCount),
    });
    return new StreamableFile(buffer);
  }

  @MemberHasPermission({ permissions: { weighing: ['read'] } })
  @Get('plate-lookup')
  plateLookup(
    @Session() session: UserSession,
    @Query() query: PlateLookupQueryDto,
  ) {
    return this.plateLookupService.lookup(
      session.session.activeOrganizationId!,
      query.plate,
    );
  }

  @MemberHasPermission({ permissions: { weighing: ['read'] } })
  @Get('clients/:clientId/generators')
  clientGenerators(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
  ) {
    return this.disposalTripsService.listClientGenerators(
      session.session.activeOrganizationId!,
      clientId,
    );
  }

  @MemberHasPermission({ permissions: { weighing: ['read'] } })
  @Get('clients/:clientId/generators/document-types')
  generatorDocumentTypes(@Session() session: UserSession) {
    return this.disposalTripsService.generatorDocumentTypes(
      session.session.activeOrganizationId!,
    );
  }

  @Audited('ClientGenerator')
  @MemberHasPermission({ permissions: { weighing: ['registerEntry'] } })
  @Post('clients/:clientId/generators')
  addClientGenerator(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
    @Body() dto: CreateWeighingGeneratorDto,
  ) {
    return this.disposalTripsService.addClientGenerator(
      session.session.activeOrganizationId!,
      clientId,
      dto,
    );
  }

  @MemberHasPermission({ permissions: { weighing: ['read'] } })
  @Get('client-waste-types')
  clientWasteTypes(
    @Session() session: UserSession,
    @Query() query: ClientWasteTypesQueryDto,
  ) {
    return this.disposalTripsService.findClientWasteTypeOptions(
      session.session.activeOrganizationId!,
      query.clientId,
      query.serviceDate,
    );
  }

  @MemberHasPermission({ permissions: { weighing: ['read'] } })
  @Get('trips/:id/detail')
  detail(@Session() session: UserSession, @Param('id') id: string) {
    return this.disposalTripsService.getDetail(
      session.session.activeOrganizationId!,
      id,
    );
  }

  @MemberHasPermission({ permissions: { scheduledService: ['viewEvidence'] } })
  @Get('trips/:tripId/evidence')
  evidence(@Session() session: UserSession, @Param('tripId') tripId: string) {
    return this.tripEvidenceService.list(
      session.session.activeOrganizationId!,
      tripId,
    );
  }

  @MemberHasPermission({ permissions: { scheduledService: ['viewEvidence'] } })
  @SkipApiResponse()
  @Get('trips/:tripId/evidence/:serviceId/photos/:photoId')
  async evidencePhoto(
    @Session() session: UserSession,
    @Param('tripId') tripId: string,
    @Param('serviceId') serviceId: string,
    @Param('photoId') photoId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { absolutePath, mimeType } = await this.tripEvidenceService.getPhoto(
      session.session.activeOrganizationId!,
      tripId,
      serviceId,
      photoId,
    );
    res.set({
      'Content-Type': mimeType,
      'Cache-Control': 'private',
    });
    return streamFile(absolutePath);
  }

  @MemberHasPermission({
    permissions: { scheduledService: ['recordResult'] },
  })
  @Get('services/:scheduledServiceId/weighing-info')
  weighingInfo(
    @Session() session: UserSession,
    @Param('scheduledServiceId') scheduledServiceId: string,
  ) {
    return this.disposalTripsService.getWeighingInfoForService(
      session.session.activeOrganizationId!,
      scheduledServiceId,
    );
  }

  @MemberHasPermission({ permissions: { weighing: ['read'] } })
  @SkipApiResponse()
  @Get('trips/:id/ticket')
  async ticket(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Query() query: DisposalTripTicketQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { ticketNumber, pdf } = await this.ticketService.generate(
      session.session.activeOrganizationId!,
      id,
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

  @MemberHasPermission({ permissions: { weighing: ['read'] } })
  @Post('scales/:id/read')
  readScale() {
    return this.disposalTripsService.readScale();
  }

  @MemberHasPermission({ permissions: { weighing: ['registerEntry'] } })
  @Post('trips/:id/entry')
  registerEntry(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: RegisterEntryDto,
  ) {
    return this.disposalTripsService.registerEntry(
      session.session.activeOrganizationId!,
      id,
      dto,
      session.user.id,
    );
  }

  @MemberHasPermission({ permissions: { weighing: ['registerEntry'] } })
  @Post('client-arrivals')
  registerClientArrival(
    @Session() session: UserSession,
    @Body() dto: RegisterClientArrivalDto,
  ) {
    return this.disposalTripsService.registerClientArrival(
      session.session.activeOrganizationId!,
      dto,
      session.user.id,
    );
  }

  @MemberHasPermission({ permissions: { weighing: ['registerExit'] } })
  @Post('trips/:id/unload')
  confirmUnload(@Session() session: UserSession, @Param('id') id: string) {
    return this.disposalTripsService.confirmUnloadByScale(
      session.session.activeOrganizationId!,
      id,
      session.user.id,
    );
  }

  @MemberHasPermission({ permissions: { weighing: ['registerExit'] } })
  @Post('trips/:id/exit')
  registerExit(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: RegisterExitDto,
  ) {
    return this.disposalTripsService.registerExit(
      session.session.activeOrganizationId!,
      id,
      dto,
      session.user.id,
    );
  }

  @MemberHasPermission({ permissions: { weighing: ['adjustAllocation'] } })
  @Patch('trips/:id/allocation')
  adjustAllocation(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: AdjustAllocationDto,
  ) {
    return this.disposalTripsService.adjustAllocation(
      session.session.activeOrganizationId!,
      id,
      dto,
      session.user.id,
    );
  }
}
