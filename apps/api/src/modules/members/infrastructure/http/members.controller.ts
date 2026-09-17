import {
  Body,
  Controller,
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
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { MembersService } from '../../application/members.service';
import { AssignMemberAreaDto } from './dto/assign-member-area.dto';
import { CreateMemberDto } from './dto/create-member.dto';
import { CreateMemberAccountDto } from './dto/create-member-account.dto';
import { ListMembersDto } from './dto/list-members.dto';
import { SearchUsersDto } from './dto/search-users.dto';
import { SetMemberPasswordDto } from './dto/set-member-password.dto';
import { UpdateMemberUserDto } from './dto/update-member-user.dto';

@RequireActiveOrg()
@Controller('members')
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Get()
  findAll(@Session() session: UserSession, @Query() dto: ListMembersDto) {
    return this.membersService.findAll(
      session.session.activeOrganizationId!,
      dto.role,
    );
  }

  @MemberHasPermission({ permissions: { member: ['create'] } })
  @Get('search')
  searchUsers(@Session() session: UserSession, @Query() dto: SearchUsersDto) {
    return this.membersService.searchUsers(
      dto.q,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Member')
  @MemberHasPermission({ permissions: { member: ['create'] } })
  @Post()
  createMember(@Session() session: UserSession, @Body() dto: CreateMemberDto) {
    return this.membersService.createMember(
      dto.userId,
      dto.role,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Member')
  @MemberHasPermission({ permissions: { member: ['create'] } })
  @Post('account')
  createMemberAccount(
    @Session() session: UserSession,
    @Body() dto: CreateMemberAccountDto,
  ) {
    return this.membersService.createMemberAccount(
      dto,
      session.session.activeOrganizationId!,
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.membersService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Member')
  @MemberHasPermission({ permissions: { member: ['updateUser'] } })
  @Patch(':id/user')
  updateMemberUser(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateMemberUserDto,
  ) {
    return this.membersService.updateMemberUser(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Member')
  @MemberHasPermission({ permissions: { member: ['setPassword'] } })
  @Post(':id/password')
  setMemberPassword(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetMemberPasswordDto,
  ) {
    return this.membersService.setMemberPassword(
      id,
      session.session.activeOrganizationId!,
      session.user.id,
      dto,
    );
  }

  @Audited('Member')
  @MemberHasPermission({ permissions: { area: ['assignMember'] } })
  @Patch(':id/area')
  updateArea(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: AssignMemberAreaDto,
  ) {
    return this.membersService.updateArea(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }
}
