import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import type { Auth } from '../../../../../lib/Auth';
import { createResetPasswordLink } from '../../../../../lib/reset-password-link';
import { getSystemSettings } from '../../../../../lib/system-settings-cache';
import { passwordPolicyError } from '@repo/shared';
import { isExclusiveAccount } from '../../../../../lib/account-exclusivity';
import {
  SCHEDULING_NOTIFICATION_PORT,
  type SchedulingNotificationPort,
} from '../../../domain/ports/scheduling-notification.port';

export type DriverPortalAccessResult = {
  userId: string;
  resent: boolean;
};

export type DriverPortalSetPasswordResult = {
  userId: string;
  created: boolean;
};

@Injectable()
export class DriverPortalProvisioningService {
  constructor(
    private readonly authService: AuthService<Auth>,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(SCHEDULING_NOTIFICATION_PORT)
    private readonly notifications: SchedulingNotificationPort,
  ) {}

  async grantAccess(
    driverId: string,
    organizationId: string,
  ): Promise<DriverPortalAccessResult> {
    const driver = await this.prisma.driver.findFirst({
      where: { id: driverId, organizationId, deletedAt: null },
    });
    if (!driver) throw new NotFoundException('Conductor no encontrado.');
    if (!driver.isActive) {
      throw new BadRequestException(
        'El conductor está inactivo. Actívalo antes de darle acceso a la app.',
      );
    }

    const email = this.requireEmail(driver.email);
    const resent = !!driver.userId;
    const userId =
      driver.userId ?? (await this.resolveDriverUser(driver.name, email));

    if (!resent) {
      await this.prisma.driver.update({
        where: { id: driver.id },
        data: { userId },
      });
    }

    const url = await createResetPasswordLink(this.prisma, this.config, userId);
    await this.notifications.notifyDriverPortalInvitation(
      email,
      url,
      organizationId,
    );

    return { userId, resent };
  }

  async setPassword(
    driverId: string,
    organizationId: string,
    password: string,
  ): Promise<DriverPortalSetPasswordResult> {
    const driver = await this.prisma.driver.findFirst({
      where: { id: driverId, organizationId, deletedAt: null },
    });
    if (!driver) throw new NotFoundException('Conductor no encontrado.');
    if (!driver.isActive) {
      throw new BadRequestException(
        'El conductor está inactivo. Actívalo antes de darle acceso a la app.',
      );
    }

    const { passwordMinLength } = await getSystemSettings(this.prisma);
    const policyError = passwordPolicyError(password, passwordMinLength);
    if (policyError) {
      throw new BadRequestException(policyError);
    }

    const email = this.requireEmail(driver.email);
    const created = !driver.userId;
    const existingUserId =
      driver.userId ?? (await this.findExistingDriverUserId(email));
    if (
      existingUserId &&
      !(await isExclusiveAccount(this.prisma, existingUserId, organizationId))
    ) {
      throw new ForbiddenException(
        'Este conductor comparte su cuenta con otra organización. Envía un enlace de acceso para que el conductor defina su contraseña.',
      );
    }
    const userId =
      existingUserId ?? (await this.resolveDriverUser(driver.name, email));

    if (created) {
      await this.prisma.driver.update({
        where: { id: driver.id },
        data: { userId },
      });
    }

    const ctx = await this.authService.instance.$context;
    const hash = await ctx.password.hash(password);
    const accounts = await ctx.internalAdapter.findAccounts(userId);
    const credential = accounts.find(
      (account) => account.providerId === 'credential',
    );

    if (credential) {
      await ctx.internalAdapter.updateAccount(credential.id, {
        password: hash,
      });
    } else {
      await ctx.internalAdapter.linkAccount({
        userId,
        providerId: 'credential',
        accountId: userId,
        password: hash,
      });
    }

    return { userId, created };
  }

  private requireEmail(email: string | null): string {
    if (!email) {
      throw new BadRequestException(
        'El conductor no tiene correo. Regístralo antes de darle acceso a la app.',
      );
    }
    return email.toLowerCase();
  }

  private async findExistingDriverUserId(
    email: string,
  ): Promise<string | null> {
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, role: true },
    });
    if (!existing) return null;
    return (existing.role ?? '').split(',').includes('driver')
      ? existing.id
      : null;
  }

  private async resolveDriverUser(
    name: string,
    email: string,
  ): Promise<string> {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      const roles = (existing.role ?? '').split(',');
      if (roles.includes('driver')) return existing.id;
      throw new ConflictException(
        'Correo ya registrado en otra cuenta (equipo o cliente). Actualiza el correo del conductor.',
      );
    }

    const tempPassword = randomBytes(18).toString('base64url');
    const { user: created } = await this.authService.api.createUser({
      body: { name, email, password: tempPassword },
    });
    await this.prisma.user.update({
      where: { id: created.id },
      data: { role: 'driver', emailVerified: true },
    });
    return created.id;
  }
}
