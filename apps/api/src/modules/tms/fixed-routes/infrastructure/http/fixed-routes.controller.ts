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
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { ApiResponseDto } from '../../../../../common/res/response';
import { FixedRoutesService } from '../../application/fixed-routes.service';
import { CreateFixedRouteDto } from './dto/create-fixed-route.dto';
import { UpdateFixedRouteDto } from './dto/update-fixed-route.dto';
import { SetFixedRouteActiveDto } from './dto/set-fixed-route-active.dto';
import { FixedRoutesQueryDto } from './dto/fixed-routes-query.dto';
import { FixedRouteWasteTypesQueryDto } from './dto/fixed-route-waste-types-query.dto';

@RequireActiveOrg()
@Controller(['route-templates', 'fixed-routes'])
export class FixedRoutesController {
  constructor(private readonly fixedRoutesService: FixedRoutesService) {}

  @Audited('FixedRoute')
  @MemberHasPermission({ permissions: { fixedRoute: ['create'] } })
  @Post()
  async create(
    @Session() session: UserSession,
    @Body() dto: CreateFixedRouteDto,
  ) {
    const { fixedRoute, notification, contractWarnings } =
      await this.fixedRoutesService.create(
        session.session.activeOrganizationId!,
        dto,
      );
    return ApiResponseDto.ok(fixedRoute, 'OK', {
      notification,
      contractWarnings,
    });
  }

  @Get()
  findAll(
    @Session() session: UserSession,
    @Query() query: FixedRoutesQueryDto,
  ) {
    return this.fixedRoutesService.findAll(
      session.session.activeOrganizationId!,
      query,
    );
  }

  @MemberHasPermission({ permissions: { fixedRoute: ['read'] } })
  @Get('client-reference/:clientId')
  findClientReference(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
  ) {
    return this.fixedRoutesService.findClientReference(
      session.session.activeOrganizationId!,
      clientId,
    );
  }

  @MemberHasPermission({ permissions: { fixedRoute: ['read'] } })
  @Get('client-waste-types')
  findClientWasteTypes(
    @Session() session: UserSession,
    @Query() query: FixedRouteWasteTypesQueryDto,
  ) {
    return this.fixedRoutesService.findClientWasteTypeOptions(
      session.session.activeOrganizationId!,
      query.clientId,
      query.date,
      {
        search: query.search,
        ids: query.ids,
        offset: query.offset,
        limit: query.ids ? Math.max(query.ids.length, 1) : query.limit,
      },
    );
  }

  @MemberHasPermission({ permissions: { fixedRoute: ['read'] } })
  @Get('client-final-destinations')
  findClientFinalDestinations(
    @Session() session: UserSession,
    @Query('clientIds') clientIds?: string,
  ) {
    const ids = (clientIds ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
      .slice(0, 200);
    return this.fixedRoutesService.findClientFinalDestinations(
      session.session.activeOrganizationId!,
      ids,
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
  async update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateFixedRouteDto,
  ) {
    const { fixedRoute, notification, contractWarnings } =
      await this.fixedRoutesService.update(
        id,
        session.session.activeOrganizationId!,
        dto,
      );
    return ApiResponseDto.ok(fixedRoute, 'OK', {
      notification,
      contractWarnings,
    });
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
