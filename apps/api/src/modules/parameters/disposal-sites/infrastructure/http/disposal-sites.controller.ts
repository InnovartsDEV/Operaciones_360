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
import { ApiResponseDto } from '../../../../../common/res/response';
import { DisposalSitesService } from '../../application/disposal-sites.service';
import { CreateDisposalSiteDto } from './dto/create-disposal-site.dto';
import { UpdateDisposalSiteDto } from './dto/update-disposal-site.dto';
import { SetDisposalSiteActiveDto } from './dto/set-disposal-site-active.dto';
import { AssignDisposalSiteWasteTypeDto } from './dto/assign-disposal-site-waste-type.dto';

@RequireActiveOrg()
@Controller('disposal-sites')
export class DisposalSitesController {
  constructor(private readonly disposalSitesService: DisposalSitesService) {}

  @Audited('DisposalSite')
  @MemberHasPermission({ permissions: { disposalSite: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateDisposalSiteDto) {
    return this.disposalSitesService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.disposalSitesService.findAll(
      session.session.activeOrganizationId!,
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.disposalSitesService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('DisposalSite')
  @MemberHasPermission({ permissions: { disposalSite: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateDisposalSiteDto,
  ) {
    return this.disposalSitesService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('DisposalSiteWasteType')
  @MemberHasPermission({ permissions: { disposalSite: ['assignWasteType'] } })
  @Post(':id/waste-types')
  assignWasteType(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: AssignDisposalSiteWasteTypeDto,
  ) {
    return this.disposalSitesService.assignWasteType(
      id,
      session.session.activeOrganizationId!,
      dto.wasteTypeId,
    );
  }

  @MemberHasPermission({ permissions: { disposalSite: ['read'] } })
  @Get(':id/waste-types')
  listWasteTypes(@Session() session: UserSession, @Param('id') id: string) {
    return this.disposalSitesService.listWasteTypes(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('DisposalSiteWasteType')
  @MemberHasPermission({ permissions: { disposalSite: ['assignWasteType'] } })
  @Delete(':id/waste-types/:wasteTypeId')
  unassignWasteType(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('wasteTypeId') wasteTypeId: string,
  ) {
    return this.disposalSitesService.unassignWasteType(
      id,
      session.session.activeOrganizationId!,
      wasteTypeId,
    );
  }

  @Audited('DisposalSite')
  @MemberHasPermission({ permissions: { disposalSite: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.disposalSitesService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('DisposalSite')
  @MemberHasPermission({ permissions: { disposalSite: ['toggleActive'] } })
  @Patch(':id/active')
  async setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetDisposalSiteActiveDto,
  ) {
    const { site, warning } = await this.disposalSitesService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
    if (warning) {
      return ApiResponseDto.ok(site, 'OK', { warning });
    }
    return site;
  }
}
