import { betterAuth } from 'better-auth';
import { createAuthMiddleware, APIError } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { twoFactor, username, admin, organization } from 'better-auth/plugins';
import type { PrismaClient } from '@prisma/client';
import type { ConfigService } from '@nestjs/config';
import type { MailPort } from '../modules/mail/domain/ports/mail.port';
import {
  ac,
  adminRole,
  memberRole,
  globalAc,
  superadminRole,
} from './access-control';

const LOGIN_LOCKOUT_THRESHOLD = 5;
const LOGIN_LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

async function autoAcceptInvitations(
  prisma: PrismaClient,
  user: { id: string; email: string },
) {
  const email = user.email.toLowerCase();
  const invitations = await prisma.invitation.findMany({
    where: { status: 'pending', expiresAt: { gt: new Date() } },
  });
  const pending = invitations.filter(
    (invitation) => invitation.email.toLowerCase() === email,
  );
  for (const invitation of pending) {
    await prisma.$transaction([
      prisma.member.upsert({
        where: {
          organizationId_userId: {
            organizationId: invitation.organizationId,
            userId: user.id,
          },
        },
        update: {},
        create: {
          organizationId: invitation.organizationId,
          userId: user.id,
          role: invitation.role,
        },
      }),
      prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: 'accepted' },
      }),
    ]);
  }
}

export function createAuth(
  prisma: PrismaClient,
  mailer: MailPort,
  config: ConfigService,
) {
  const webUrl = config.get<string>('WEB_URL') ?? 'http://localhost:5173';

  return betterAuth({
    secret: config.get<string>('BETTER_AUTH_SECRET'),
    baseURL: config.get<string>('BETTER_AUTH_URL'),
    basePath: '/api/auth',
    trustedOrigins: config.get<string>('TRUSTED_ORIGINS')?.split(',') ?? [
      webUrl,
    ],

    database: prismaAdapter(prisma, {
      provider: 'postgresql',
    }),

    session: {
      expiresIn: 30 * 60,
      updateAge: 5 * 60,
    },

    user: {
      additionalFields: {
        status: {
          type: 'boolean',
          defaultValue: true,
          input: false,
        },
      },
    },

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      sendResetPassword: async ({ user, url }) => {
        await mailer.sendResetPassword(user.email, url);
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await mailer.sendVerificationEmail(user.email, url);
      },
      afterEmailVerification: async (user) => {
        try {
          await autoAcceptInvitations(prisma, user);
        } catch (error) {
          console.error('Failed to auto-accept invitations:', error);
        }
      },
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-in/email') return;
        const email = (ctx.body as { email?: string })?.email?.toLowerCase();
        if (!email) return;
        const user = await prisma.user.findUnique({ where: { email } });
        if (user?.lockedUntil && user.lockedUntil > new Date()) {
          throw new APIError('TOO_MANY_REQUESTS', {
            message:
              'Cuenta bloqueada temporalmente por demasiados intentos fallidos.',
          });
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-in/email') return;
        const email = (ctx.body as { email?: string })?.email?.toLowerCase();
        if (!email) return;
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return;
        const failed = ctx.context.returned instanceof APIError;
        if (failed) {
          const count = user.failedLoginCount + 1;
          await prisma.user.update({
            where: { id: user.id },
            data: {
              failedLoginCount: count,
              lockedUntil:
                count >= LOGIN_LOCKOUT_THRESHOLD
                  ? new Date(Date.now() + LOGIN_LOCKOUT_WINDOW_MS)
                  : user.lockedUntil,
            },
          });
        } else if (user.failedLoginCount > 0 || user.lockedUntil) {
          await prisma.user.update({
            where: { id: user.id },
            data: { failedLoginCount: 0, lockedUntil: null },
          });
        }
      }),
    },
    databaseHooks: {},

    plugins: [
      twoFactor({
        issuer: 'operations360',
      }),
      username(),

      admin({
        defaultRole: 'user',
        adminRoles: ['superadmin'],
        ac: globalAc,
        roles: { superadmin: superadminRole },
      }),
      organization({
        ac,
        roles: { admin: adminRole, member: memberRole },
        creatorRole: 'admin',
        dynamicAccessControl: { enabled: true },
        requireEmailVerificationOnInvitation: false,
        sendInvitationEmail: async ({ email, id }) => {
          await mailer.sendInvitationEmail(
            email,
            `${webUrl}/accept-invitation?id=${id}`,
          );
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
