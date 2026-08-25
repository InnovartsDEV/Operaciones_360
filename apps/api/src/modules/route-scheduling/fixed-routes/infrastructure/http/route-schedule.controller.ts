import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../audit/infrastructure/http/audited.decorator';
import { RouteScheduleService } from '../../application/route-schedule.service';
import { ExcludeServiceDto } from './dto/exclude-service.dto';

@RequireActiveOrg()
@Controller('route-schedule')
export class RouteScheduleController {
  constructor(private readonly routeScheduleService: RouteScheduleService) {}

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

  @Audited('RouteExclusion')
  @MemberHasPermission({ permissions: { fixedRoute: ['exclude'] } })
  @Post('exclude')
  exclude(@Session() session: UserSession, @Body() dto: ExcludeServiceDto) {
    return this.routeScheduleService.excludeService(
      session.session.activeOrganizationId!,
      dto,
    );
  }
}
