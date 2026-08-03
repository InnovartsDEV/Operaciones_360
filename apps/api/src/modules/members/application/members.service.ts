import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { randomBytes } from 'crypto';
import type { AssignMemberArea, CreateMemberAccount } from '@repo/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AREA_REPOSITORY } from '../../areas/domain/ports/area.repository.port';
import {
  MEMBER_REPOSITORY,
  type MemberRepositoryPort,
} from '../domain/ports/member.repository.port';
import type { AreaRepositoryPort } from '../../areas/domain/ports/area.repository.port';
import type { Auth } from '../../../lib/Auth';

@Injectable()
export class MembersService {
  constructor(
    @Inject(MEMBER_REPOSITORY)
    private readonly memberRepository: MemberRepositoryPort,
    @Inject(AREA_REPOSITORY)
    private readonly areaRepository: AreaRepositoryPort,
    private readonly authService: AuthService<Auth>,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  findAll(organizationId: string) {
    return this.memberRepository.findAll(organizationId);
  }

  searchUsers(q: string, organizationId: string) {
    return this.memberRepository.searchUsers(q, organizationId);
  }

  createMember(userId: string, role: string, organizationId: string) {
    return this.authService.api.addMember({
      body: {
        userId,
        role: role as 'admin' | 'member',
        organizationId,
      },
    });
  }

  /**
   * Admin creates a full account for a member: sign up (better-auth's own
   * path, so username rules + password hashing + account linking are handled),
   * mark the email verified (the admin vouches for it), add them to the org,
   * then email a reset-password link so they set their own password. No
   * plaintext password ever leaves the server.
   */
  async createMemberAccount(dto: CreateMemberAccount, organizationId: string) {
    const webUrl =
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173';
    const tempPassword = randomBytes(18).toString('base64url');

    let createdUser: { id: string } | undefined;
    try {
      const { user } = await this.authService.api.signUpEmail({
        body: {
          name: dto.name,
          email: dto.email,
          username: dto.username,
          password: tempPassword,
        },
      });
      createdUser = user;
    } catch (error) {
      const message =
        (error as { message?: string }).message ?? 'Unknown error';
      const isDuplicate =
        message.includes('USER_ALREADY_EXISTS') ||
        message.includes('USERNAME_ALREADY_EXISTS') ||
        message.toLowerCase().includes('already exists');
      if (isDuplicate) {
        throw new BadRequestException(
          'Ya existe una cuenta con ese correo o usuario.',
        );
      }
      throw error;
    }

    if (!createdUser) {
      throw new BadRequestException('No se pudo crear la cuenta.');
    }

    await this.prisma.user.update({
      where: { id: createdUser.id },
      data: { emailVerified: true },
    });

    const member = await this.authService.api.addMember({
      body: {
        userId: createdUser.id,
        role: dto.role as 'admin' | 'member',
        organizationId,
      },
    });

    try {
      await this.authService.api.requestPasswordReset({
        body: { email: dto.email, redirectTo: `${webUrl}/reset-password` },
      });
    } catch {
      // Account + membership already created; the member can use the
      // "forgot password" flow if this email never arrives.
    }

    return member;
  }

  async findOne(id: string, organizationId: string) {
    const member = await this.memberRepository.findById(id);

    if (!member || member.organizationId !== organizationId) {
      throw new NotFoundException('Member not found');
    }

    return member;
  }

  async updateArea(id: string, organizationId: string, dto: AssignMemberArea) {
    const member = await this.memberRepository.findById(id);

    if (!member || member.organizationId !== organizationId) {
      throw new NotFoundException('Member not found');
    }

    if (dto.areaId) {
      const area = await this.areaRepository.findById(dto.areaId);
      if (!area || area.organizationId !== organizationId) {
        throw new BadRequestException('Area not found');
      }
    }

    return this.memberRepository.updateArea(id, dto);
  }
}
