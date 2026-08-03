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
import { SearchUsersDto } from './dto/search-users.dto';

// Read-only (list) + app-specific writes (area assignment, user search for the
// "add member directly" flow, and direct member creation). Identity writes
// (invite, remove, change role) stay on better-auth's own
// /api/auth/organization/* endpoints so its permission checks and hooks
// (last-admin guard — creatorRole is 'admin', see lib/Auth.ts — invitation
// flow, etc.) aren't bypassed.
@RequireActiveOrg()
@Controller('members')
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Get()
  findAll(@Session() session: UserSession) {
    return this.membersService.findAll(session.session.activeOrganizationId!);
  }

  // Declared before :id so the literal path wins. Searchable users are those
  // with a matching email who aren't already members of the active org.
  @MemberHasPermission({ permissions: { member: ['create'] } })
  @Get('search')
  searchUsers(@Session() session: UserSession, @Query() dto: SearchUsersDto) {
    return this.membersService.searchUsers(
      dto.q,
      session.session.activeOrganizationId!,
    );
  }

  // Direct member creation (no invitation). better-auth's addMember endpoint
  // is server-only, so this Nest endpoint gates it behind the org admin
  // `member:create` permission and delegates to the auth instance.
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

  // Admin creates a full account for a member (sign-up + membership + a
  // reset-password email). Lives on the API side because it calls better-auth
  // server-only endpoints (signUpEmail/requestPasswordReset) plus Prisma to
  // mark the email verified on behalf of the admin.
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

  // Assign (or unassign, areaId: null) a member to an area — drives the
  // org chart. Gated on the `area:assignMember` permission, not `member:*`.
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
