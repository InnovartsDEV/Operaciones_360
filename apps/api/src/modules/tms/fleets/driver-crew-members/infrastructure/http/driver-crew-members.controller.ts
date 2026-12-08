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
import { Audited } from '../../../../../core/audit/infrastructure/http/audited.decorator';
import { DriverCrewMembersService } from '../../application/driver-crew-members.service';
import { CreateDriverCrewMemberDto } from './dto/create-driver-crew-member.dto';
import { UpdateDriverCrewMemberDto } from './dto/update-driver-crew-member.dto';

@RequireActiveOrg()
@Controller(['crew-members', 'driver-crew-members'])
export class DriverCrewMembersController {
  constructor(
    private readonly driverCrewMembersService: DriverCrewMembersService,
  ) {}

  @Audited('DriverCrewMember')
  @MemberHasPermission({ permissions: { driver: ['create'] } })
  @Post()
  create(
    @Session() session: UserSession,
    @Body() dto: CreateDriverCrewMemberDto,
  ) {
    return this.driverCrewMembersService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.driverCrewMembersService.findAll(
      session.session.activeOrganizationId!,
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.driverCrewMembersService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('DriverCrewMember')
  @MemberHasPermission({ permissions: { driver: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateDriverCrewMemberDto,
  ) {
    return this.driverCrewMembersService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('DriverCrewMember')
  @MemberHasPermission({ permissions: { driver: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.driverCrewMembersService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }
}
