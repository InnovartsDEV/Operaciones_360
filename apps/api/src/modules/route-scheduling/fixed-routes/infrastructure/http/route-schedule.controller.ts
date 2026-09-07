import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../audit/infrastructure/http/audited.decorator';
import { ApiResponseDto } from '../../../../../common/res/response';
import { RouteScheduleService } from '../../application/route-schedule.service';
import { PlannedRouteService } from '../../application/planned-route.service';
import { ExcludeServiceDto } from './dto/exclude-service.dto';
import { ReassignVehicleDto } from './dto/reassign-vehicle.dto';

@RequireActiveOrg()
@Controller('route-schedule')
export class RouteScheduleController {
  constructor(
    private readonly routeScheduleService: RouteScheduleService,
    private readonly plannedRouteService: PlannedRouteService,
  ) {}

  @MemberHasPermission({ permissions: { fixedRoute: ['read'] } })
  @Get()
  getSchedule(@Session() session: UserSession, @Query('date') date: string) {
    return this.routeScheduleService.getSchedule(
      session.session.activeOrganizationId!,
      date,
    );
  }

  @MemberHasPermission({ permissions: { fixedRoute: ['read'] } })
  @Get('week')
  getWeek(@Session() session: UserSession, @Query('start') start: string) {
    return this.routeScheduleService.getWeek(
      session.session.activeOrganizationId!,
      start,
    );
  }

  @MemberHasPermission({ permissions: { fixedRoute: ['read'] } })
  @Get('planned-stops')
  getPlannedStops(
    @Session() session: UserSession,
    @Query('date') date: string,
    @Query('vehicleId') vehicleId: string,
  ) {
    if (!vehicleId) {
      throw new BadRequestException('vehicleId is required');
    }
    return this.plannedRouteService.getPlannedRoute(
      session.session.activeOrganizationId!,
      date,
      vehicleId,
    );
  }

  @Audited('RouteExclusion')
  @MemberHasPermission({ permissions: { fixedRoute: ['exclude'] } })
  @Post('exclude')
  exclude(@Session() session: UserSession, @Body() dto: ExcludeServiceDto) {
    return this.routeScheduleService.excludeService(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @MemberHasPermission({ permissions: { fixedRoute: ['reassignVehicle'] } })
  @Post('reassign-vehicle')
  async reassignVehicle(
    @Session() session: UserSession,
    @Body() dto: ReassignVehicleDto,
  ) {
    const { services, notification } =
      await this.routeScheduleService.reassignVehicle(
        session.session.activeOrganizationId!,
        dto,
        session.user.id,
      );
    return ApiResponseDto.ok(services, 'OK', { notification });
  }
}
