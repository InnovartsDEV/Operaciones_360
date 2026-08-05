import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../audit/infrastructure/http/audited.decorator';
import { ZonesService } from '../../application/zones.service';
import { CreateZoneDto } from './dto/create-zone.dto';
import { UpdateZoneDto } from './dto/update-zone.dto';
import { SetZoneActiveDto } from './dto/set-zone-active.dto';

@RequireActiveOrg()
@Controller('zones')
export class ZonesController {
  constructor(private readonly zonesService: ZonesService) {}

  @Audited('Zone')
  @MemberHasPermission({ permissions: { zone: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateZoneDto) {
    return this.zonesService.create(session.session.activeOrganizationId!, dto);
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.zonesService.findAll(session.session.activeOrganizationId!);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.zonesService.findOne(id, session.session.activeOrganizationId!);
  }

  @Audited('Zone')
  @MemberHasPermission({ permissions: { zone: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateZoneDto,
  ) {
    return this.zonesService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Zone')
  @MemberHasPermission({ permissions: { zone: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.zonesService.remove(id, session.session.activeOrganizationId!);
  }

  @Audited('Zone')
  @MemberHasPermission({ permissions: { zone: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetZoneActiveDto,
  ) {
    return this.zonesService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
  }
}
