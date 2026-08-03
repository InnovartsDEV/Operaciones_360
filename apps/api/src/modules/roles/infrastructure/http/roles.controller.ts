import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { RolesService } from '../../application/roles.service';
import { SetRoleActiveDto } from './dto/set-role-active.dto';

@RequireActiveOrg()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  findAll(@Session() session: UserSession) {
    return this.rolesService.findAll(session.session.activeOrganizationId!);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.rolesService.findOne(id, session.session.activeOrganizationId!);
  }

  @Audited('Role')
  @MemberHasPermission({ permissions: { role: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetRoleActiveDto,
  ) {
    return this.rolesService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
  }
}
