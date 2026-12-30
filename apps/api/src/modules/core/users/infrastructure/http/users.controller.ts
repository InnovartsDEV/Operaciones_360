import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { UsersService } from '../../application/users.service';
import { BanUserDto } from './dto/ban-user.dto';
import { ListUsersDto } from './dto/list-users.dto';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@Roles(['superadmin'])
@CrossOrganization()
@Controller('admin/users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(@Query() dto: ListUsersDto) {
    return this.usersService.list(dto);
  }

  @Audited('User')
  @Post(':id/ban')
  ban(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: BanUserDto,
  ) {
    return this.usersService.ban(id, session.user.id, dto);
  }

  @Audited('User')
  @Post(':id/unban')
  unban(@Param('id') id: string) {
    return this.usersService.unban(id);
  }

  @Get('organizations')
  listOrganizations() {
    return this.usersService.listOrganizationsByUser();
  }

  @Get(':id/sessions')
  listSessions(@Param('id') id: string) {
    return this.usersService.listSessions(id);
  }

  @Audited('UserSession')
  @Post(':id/sessions/revoke-all')
  revokeAllSessions(@Param('id') id: string) {
    return this.usersService.revokeAllSessions(id);
  }

  @Audited('UserSession')
  @Post(':id/sessions/:token/revoke')
  revokeSession(@Param('id') id: string, @Param('token') token: string) {
    return this.usersService.revokeSession(id, token);
  }
}
