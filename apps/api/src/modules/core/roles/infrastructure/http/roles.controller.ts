import {
  BadRequestException,
  Body,
  Controller,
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
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { RolesService } from '../../application/roles.service';
import { isBuiltInRoleName } from '../../../../../lib/role-permissions';
import { SetRoleActiveDto } from './dto/set-role-active.dto';
import { UpdateBuiltInRolePermissionDto } from './dto/update-built-in-role-permission.dto';
import { CreateCustomRoleDto } from './dto/create-custom-role.dto';
import { UpdateCustomRoleDto } from './dto/update-custom-role.dto';

function actorOf(session: UserSession) {
  const userRole = session.user.role ?? '';
  const isSuperAdmin = Array.isArray(userRole)
    ? userRole.includes('superadmin')
    : userRole.split(',').includes('superadmin');
  return { userId: session.user.id, isSuperAdmin };
}

@RequireActiveOrg()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  findAll(@Session() session: UserSession) {
    return this.rolesService.findAll(session.session.activeOrganizationId!);
  }

  @Audited('Role')
  @Post()
  createCustom(
    @Session() session: UserSession,
    @Body() dto: CreateCustomRoleDto,
  ) {
    return this.rolesService.createCustomRole(
      session.session.activeOrganizationId!,
      dto,
      actorOf(session),
    );
  }

  @Audited('Role')
  @Patch(':id')
  updateCustom(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateCustomRoleDto,
  ) {
    return this.rolesService.updateCustomRole(
      id,
      session.session.activeOrganizationId!,
      dto,
      actorOf(session),
    );
  }

  @Audited('Role')
  @Patch('built-in/:role')
  updateBuiltIn(
    @Session() session: UserSession,
    @Param('role') role: string,
    @Body() dto: UpdateBuiltInRolePermissionDto,
  ) {
    if (!isBuiltInRoleName(role)) {
      throw new BadRequestException(`Rol inválido: ${role}`);
    }
    const userRole = session.user.role ?? '';
    const isSuperAdmin = Array.isArray(userRole)
      ? userRole.includes('superadmin')
      : userRole.split(',').includes('superadmin');
    return this.rolesService.setBuiltInPermission(
      session.session.activeOrganizationId!,
      role,
      dto.permission,
      session.user.id,
      isSuperAdmin,
    );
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
