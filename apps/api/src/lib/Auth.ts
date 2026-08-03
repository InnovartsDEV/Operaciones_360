import { betterAuth } from 'better-auth';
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

/**
 * When a user verifies their email, any organization invitations pending for
 * that email are accepted automatically (member row created, invitation marked
 * accepted). This removes the separate "Aceptar invitación" step from the
 * invite flow: verify email -> already a member.
 */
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

    hooks: {},
    databaseHooks: {},

    plugins: [
      twoFactor({
        issuer: 'operations360',
      }),
      username(),
      // Global/system-level role (User.role), separate from org-scoped
      // Member.role below. Named `superadmin` (not `admin`) so it can't be
      // confused with the org role of the same name. No self-service UI to
      // grant it — see CLAUDE.md for how to assign it manually.
      admin({
        defaultRole: 'user',
        adminRoles: ['superadmin'],
        ac: globalAc,
        roles: { superadmin: superadminRole },
      }),
      organization({
        ac,
        roles: { admin: adminRole, member: memberRole },
        // The org creator becomes `admin` directly — no separate owner role.
        creatorRole: 'admin',
        dynamicAccessControl: { enabled: true },
        // Invitations are accepted automatically once the recipient verifies
        // their email (see autoAcceptInvitations above), so don't gate the
        // accept endpoint on an already-verified session too.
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
