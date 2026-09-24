import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { DriverPortalService } from '../../application/driver-portal.service';
import { DriverHistoryQueryDto } from './dto/driver-history-query.dto';

@Roles(['driver'])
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

  @Get('routes')
  routes(@Session() session: UserSession) {
    return this.service.getRoutes(session.user.id);
  }

  @Get('routes/:id')
  routeDetail(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.getRouteDetail(session.user.id, id);
  }

  @Get('services/:id')
  serviceDetail(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.getServiceDetail(session.user.id, id);
  }

  @Post('services/:id/start')
  start(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.startService(session.user.id, id);
  }

  @Post('services/:id/complete')
  complete(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.completeService(session.user.id, id);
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
