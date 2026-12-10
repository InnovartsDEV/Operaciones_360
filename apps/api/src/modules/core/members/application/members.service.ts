import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { randomBytes } from 'crypto';
import type {
  AssignMemberArea,
  CreateMemberAccount,
  SetMemberPassword,
  UpdateMemberUser,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { passwordPolicyError } from '@repo/shared';
import { AREA_REPOSITORY } from '../../areas/domain/ports/area.repository.port';
import {
  MEMBER_REPOSITORY,
  type MemberRepositoryPort,
} from '../domain/ports/member.repository.port';
import type { AreaRepositoryPort } from '../../areas/domain/ports/area.repository.port';
import type { Auth } from '../../../../lib/Auth';
import { getSystemSettings } from '../../../../lib/system-settings-cache';
import { isExclusiveAccount } from '../../../../lib/account-exclusivity';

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

  findAll(organizationId: string, role?: string) {
    return this.memberRepository.findAll(organizationId, role);
  }

  async createMemberAccount(dto: CreateMemberAccount, organizationId: string) {
    const webUrl =
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173';
    const tempPassword = randomBytes(18).toString('base64url');

    let createdUser: { id: string } | undefined;
    try {
      const { user } = await this.authService.api.createUser({
        body: {
          name: dto.name,
          email: dto.email,
          password: tempPassword,
          data: { username: dto.username, displayUsername: dto.username },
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
      void 0;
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

  async updateMemberUser(
    id: string,
    organizationId: string,
    dto: UpdateMemberUser,
  ) {
    const user = await this.resolveTargetUser(id, organizationId);

    const email = dto.email.toLowerCase();
    const emailChanged = email !== user.email.toLowerCase();

    try {
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          name: dto.name,
          email,
          username: dto.username?.toLowerCase() ?? user.username,
          displayUsername: dto.username ?? user.displayUsername,
          ...(emailChanged ? { emailVerified: true } : {}),
        },
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new BadRequestException(
          'Ya existe otra cuenta con ese correo o usuario.',
        );
      }
      throw error;
    }

    return this.memberRepository.findById(id);
  }

  async setMemberPassword(
    id: string,
    organizationId: string,
    actorUserId: string,
    dto: SetMemberPassword,
  ) {
    const user = await this.resolveTargetUser(id, organizationId);

    if (user.id === actorUserId) {
      throw new ForbiddenException(
        'Cambia tu propia contraseña desde Seguridad.',
      );
    }

    const { passwordMinLength } = await getSystemSettings(this.prisma);
    const policyError = passwordPolicyError(dto.newPassword, passwordMinLength);
    if (policyError) {
      throw new BadRequestException(policyError);
    }

    const ctx = await this.authService.instance.$context;
    const hash = await ctx.password.hash(dto.newPassword);
    const accounts = await ctx.internalAdapter.findAccounts(user.id);
    const credential = accounts.find(
      (account) => account.providerId === 'credential',
    );

    if (credential) {
      await ctx.internalAdapter.updateAccount(credential.id, {
        password: hash,
      });
    } else {
      await ctx.internalAdapter.linkAccount({
        userId: user.id,
        providerId: 'credential',
        accountId: user.id,
        password: hash,
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null },
    });
    await this.prisma.session.deleteMany({ where: { userId: user.id } });

    return { id: user.id };
  }

  private async resolveTargetUser(id: string, organizationId: string) {
    const member = await this.findOne(id, organizationId);
    const user = await this.prisma.user.findUnique({
      where: { id: member.userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const globalRoles = (user.role ?? '').split(',');
    if (globalRoles.includes('superadmin')) {
      throw new ForbiddenException(
        'No puedes modificar la cuenta de un superadministrador.',
      );
    }

    if (!(await isExclusiveAccount(this.prisma, user.id, organizationId))) {
      throw new ForbiddenException(
        'Esta cuenta también pertenece a otra organización o portal. Solo su titular puede cambiar sus credenciales; envíale un enlace de restablecimiento.',
      );
    }

    return user;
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
