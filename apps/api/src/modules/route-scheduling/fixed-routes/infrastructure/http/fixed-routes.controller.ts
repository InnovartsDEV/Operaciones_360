import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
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
import { FixedRoutesService } from '../../application/fixed-routes.service';
import { CreateFixedRouteDto } from './dto/create-fixed-route.dto';
import { UpdateFixedRouteDto } from './dto/update-fixed-route.dto';
import { SetFixedRouteActiveDto } from './dto/set-fixed-route-active.dto';

@RequireActiveOrg()
@Controller('fixed-routes')
export class FixedRoutesController {
  constructor(private readonly fixedRoutesService: FixedRoutesService) {}

  @Audited('FixedRoute')
  @MemberHasPermission({ permissions: { fixedRoute: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateFixedRouteDto) {
    return this.fixedRoutesService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(
    @Session() session: UserSession,
    @Query('vehicleId') vehicleId?: string,
    @Query('weekday') weekday?: string,
  ) {
    return this.fixedRoutesService.findAll(
      session.session.activeOrganizationId!,
      { vehicleId, weekday },
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.fixedRoutesService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('FixedRoute')
  @MemberHasPermission({ permissions: { fixedRoute: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateFixedRouteDto,
  ) {
    return this.fixedRoutesService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('FixedRoute')
  @MemberHasPermission({ permissions: { fixedRoute: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.fixedRoutesService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('FixedRoute')
  @MemberHasPermission({ permissions: { fixedRoute: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetFixedRouteActiveDto,
  ) {
    return this.fixedRoutesService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.isActive,
    );
  }
}
