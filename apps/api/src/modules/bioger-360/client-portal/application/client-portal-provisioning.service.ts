import { randomBytes } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '../../../prisma/prisma.service';
import type { Auth } from '../../../../lib/Auth';
import type { ClientPortalProvisioningPort } from '../../waste-requests/domain/ports/client-portal-provisioning.port';


@Injectable()
export class ClientPortalProvisioningService implements ClientPortalProvisioningPort {
  private readonly logger = new Logger('App - ClientPortalProvisioning');

  constructor(
    private readonly authService: AuthService<Auth>,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async ensureAccountAndInvite(
    organizationId: string,
    clientId: string,
    email: string,
    name: string,
  ): Promise<void> {
    const normalizedEmail = email.toLowerCase();
    const webUrl =
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173';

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
        return;
      }
    } else {
      const tempPassword = randomBytes(18).toString('base64url');
      const { user: created } = await this.authService.api.signUpEmail({
        body: { name, email: normalizedEmail, password: tempPassword },
      });
      // Direct DB write, not authService.api.setRole — that endpoint requires
      // the *caller's* session headers (it's an admin-only action), which a
      // server-to-server provisioning call doesn't have. Same approach
      // CLAUDE.md documents for assigning 'superadmin' outside the app.
      user = await this.prisma.user.update({
        where: { id: created.id },
        data: { role: 'client', emailVerified: true },
      });
    }

    await this.prisma.clientPortalAccount.create({
      data: { organizationId, clientId, userId: user.id },
    });

    await this.authService.api.requestPasswordReset({
      body: { email: normalizedEmail, redirectTo: `${webUrl}/reset-password` },
    });
  }
}
