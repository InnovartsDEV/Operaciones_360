import { randomBytes } from 'crypto';
import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '../../../prisma/prisma.service';
import type { Auth } from '../../../../lib/Auth';
import { MAIL_PORT, type MailPort } from '../../../mail/domain/ports/mail.port';
import type {
  ClientPortalProvisioningIntent,
  ClientPortalProvisioningPort,
} from '../../waste-requests/domain/ports/client-portal-provisioning.port';

const RESET_PASSWORD_TOKEN_TTL_SECONDS = 3600;

@Injectable()
export class ClientPortalProvisioningService implements ClientPortalProvisioningPort {
  private readonly logger = new Logger('App - ClientPortalProvisioning');

  constructor(
    private readonly authService: AuthService<Auth>,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(MAIL_PORT) private readonly mailer: MailPort,
  ) {}

  async ensureAccountAndInvite(
    organizationId: string,
    clientId: string,
    email: string,
    name: string,
    intent: ClientPortalProvisioningIntent,
  ): Promise<void> {
    const normalizedEmail = email.toLowerCase();

    const alreadyLinked = await this.prisma.clientPortalAccount.findFirst({
      where: { clientId, user: { email: normalizedEmail } },
    });
    if (alreadyLinked) return;

    let user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (user) {
      const isStaff = await this.prisma.member.findFirst({
        where: { userId: user.id },
      });
      if (isStaff) {
        this.logger.warn(
          `Client portal invite skipped: ${normalizedEmail} already belongs to a staff account.`,
        );
        throw new ConflictException(
          'Correo ya registrado como miembro del equipo. Por favor, use otra cuenta de correo electronico',
        );
      }
    } else {
      const tempPassword = randomBytes(18).toString('base64url');
      const { user: created } = await this.authService.api.createUser({
        body: { name, email: normalizedEmail, password: tempPassword },
      });
      user = await this.prisma.user.update({
        where: { id: created.id },
        data: { role: 'client', emailVerified: true },
      });
    }

    await this.prisma.clientPortalAccount.create({
      data: { organizationId, clientId, userId: user.id },
    });

    const url = await this.createResetPasswordLink(user.id);
    const context = { organizationId, clientId };
    if (intent === 'PORTAL_ACCESS') {
      await this.mailer.sendClientPortalAccessGranted(
        normalizedEmail,
        url,
        context,
      );
    } else {
      await this.mailer.sendClientPortalInvitation(
        normalizedEmail,
        url,
        context,
      );
    }
  }

  private async createResetPasswordLink(userId: string): Promise<string> {
    const webUrl =
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173';
    const authBaseUrl = (
      this.config.get<string>('BETTER_AUTH_URL') ?? 'http://localhost:3000'
    ).replace(/\/+$/, '');
    const token = randomBytes(18).toString('base64url');
    const expiresAt = new Date(
      Date.now() + RESET_PASSWORD_TOKEN_TTL_SECONDS * 1000,
    );
    await this.prisma.verification.create({
      data: {
        identifier: `reset-password:${token}`,
        value: userId,
        expiresAt,
      },
    });
    const callbackURL = encodeURIComponent(`${webUrl}/reset-password`);
    return `${authBaseUrl}/api/auth/reset-password/${token}?callbackURL=${callbackURL}`;
  }
}
