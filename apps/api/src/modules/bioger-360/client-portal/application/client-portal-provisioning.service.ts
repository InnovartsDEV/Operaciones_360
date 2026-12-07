import { randomBytes } from 'crypto';
import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import type { Auth } from '../../../../lib/Auth';
import { createResetPasswordLink } from '../../../../lib/reset-password-link';
import {
  MAIL_PORT,
  type MailPort,
} from '../../../platform/mail/domain/ports/mail.port';
import type {
  ClientPortalProvisioningIntent,
  ClientPortalProvisioningPort,
} from '../../waste-requests/domain/ports/client-portal-provisioning.port';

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

    const url = await createResetPasswordLink(
      this.prisma,
      this.config,
      user.id,
    );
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
}
