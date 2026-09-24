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
import { Audited } from '../../../../../audit/infrastructure/http/audited.decorator';
import { DriversService } from '../../application/drivers.service';
import { DriverPortalProvisioningService } from '../../application/driver-portal-provisioning.service';
import { CreateDriverDto } from './dto/create-driver.dto';
import { UpdateDriverDto } from './dto/update-driver.dto';
import { SetDriverActiveDto } from './dto/set-driver-active.dto';
import { SetDriverPasswordDto } from './dto/set-driver-password.dto';

@RequireActiveOrg()
@Controller('drivers')
export class DriversController {
  constructor(
    private readonly driversService: DriversService,
    private readonly portalProvisioning: DriverPortalProvisioningService,
  ) {}

  @Audited('Driver')
  @MemberHasPermission({ permissions: { driver: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateDriverDto) {
    return this.driversService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.driversService.findAll(session.session.activeOrganizationId!);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.driversService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Driver')
  @MemberHasPermission({ permissions: { driver: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateDriverDto,
  ) {
    return this.driversService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Driver')
  @MemberHasPermission({ permissions: { driver: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.driversService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Driver')
  @MemberHasPermission({ permissions: { driver: ['invitePortal'] } })
  @Post(':id/portal-access')
  grantPortalAccess(@Session() session: UserSession, @Param('id') id: string) {
    return this.portalProvisioning.grantAccess(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Driver')
  @MemberHasPermission({ permissions: { driver: ['invitePortal'] } })
  @Post(':id/portal-access/password')
  setPortalPassword(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetDriverPasswordDto,
  ) {
    return this.portalProvisioning.setPassword(
      id,
      session.session.activeOrganizationId!,
      dto.password,
    );
  }

  @Audited('Driver')
  @MemberHasPermission({ permissions: { driver: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetDriverActiveDto,
  ) {
    return this.driversService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.isActive,
    );
  }
}
