import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { DisposalTripsService } from '../../application/disposal-trips.service';
import { DisposalTripListQueryDto } from './dto/disposal-trip-list-query.dto';
import { DisposalTripByPlateQueryDto } from './dto/disposal-trip-by-plate-query.dto';
import { RegisterEntryDto } from './dto/register-entry.dto';
import { RegisterExitDto } from './dto/register-exit.dto';

@RequireActiveOrg()
@Controller('weighing')
export class WeighingController {
  constructor(private readonly disposalTripsService: DisposalTripsService) {}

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
  @Get('trips/by-plate/:plate')
  byPlate(
    @Session() session: UserSession,
    @Param('plate') plate: string,
    @Query() query: DisposalTripByPlateQueryDto,
  ) {
    return this.disposalTripsService.lookupByPlate(
      session.session.activeOrganizationId!,
      plate,
      query.vehicleId,
    );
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
}
