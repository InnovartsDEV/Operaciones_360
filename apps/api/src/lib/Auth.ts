import { betterAuth } from 'better-auth';
import { createAuthMiddleware, APIError } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { twoFactor, username, admin, organization } from 'better-auth/plugins';
import type { PrismaClient } from '@prisma/client';
import type { ConfigService } from '@nestjs/config';
import type { MailPort } from '../modules/platform/mail/domain/ports/mail.port';
import {
  ac,
  adminRole,
  basculaRole,
  comercialRole,
  memberRole,
  globalAc,
  superadminRole,
  clientRole,
  driverRole,
} from './access-control';
import { getSystemSettings } from './system-settings-cache';
import { ensureStandardCatalogs } from './standard-catalogs';
import { ensureStandardMeasurementUnits } from './measurement-units';
import { ensureOrderWorkflow } from '../modules/pom/order-workflow/infrastructure/order-workflow-provisioning';
import {
  ensureDefaultModules,
  getEnabledModules,
} from './organization-modules';
import {
  MAX_SESSION_MINUTES,
  arePermissionsInEnabledModules,
  NIT_INVALID_MESSAGE,
  isValidNit,
  normalizeDocumentNumber,
  passwordPolicyError,
} from '@repo/shared';
import {
  getEffectiveRoles,
  isBuiltInRoleName,
  type BuiltInRoleName,
} from './role-permissions';
import { withoutOrganizationScope } from '../common/organization-scope/organization-scope.context';

async function resolveOrganizationNit(
  prisma: PrismaClient,
  raw: unknown,
  organizationId?: string,
): Promise<string> {
  if (typeof raw !== 'string' || !isValidNit(raw)) {
    throw new APIError('BAD_REQUEST', { message: NIT_INVALID_MESSAGE });
  }
  const nit = normalizeDocumentNumber(raw);
  const existing = await prisma.organization.findUnique({
    where: { nit },
    select: { id: true },
  });
  if (existing && existing.id !== organizationId) {
    throw new APIError('BAD_REQUEST', {
      message: 'Ya existe una organización con ese NIT.',
    });
  }
  return nit;
}

const EXTERNAL_ACCOUNT_MESSAGE =
  'Esta cuenta es de un cliente del portal o de un conductor y no puede unirse al equipo. Usa otro correo electrónico.';

async function isExternalAccount(
  prisma: PrismaClient,
  where: { id: string } | { email: string },
) {
  const user = await prisma.user.findFirst({
    where:
      'id' in where
        ? { id: where.id }
        : { email: { equals: where.email, mode: 'insensitive' } },
    select: { id: true, role: true },
  });
  if (!user) return false;
  const roles = (user.role ?? '').split(',').map((role) => role.trim());
  if (roles.includes('client') || roles.includes('driver')) return true;
  const portalAccounts = await withoutOrganizationScope(() =>
    prisma.clientPortalAccount.count({ where: { userId: user.id } }),
  );
  return portalAccounts > 0;
}

async function singleClientOrganization(
  prisma: PrismaClient,
  userId: string,
): Promise<string | null> {
  const accounts = await withoutOrganizationScope(() =>
    prisma.clientPortalAccount.findMany({
      where: { userId },
      select: { organizationId: true },
    }),
  );
  const organizations = new Set(accounts.map((row) => row.organizationId));
  return organizations.size === 1 ? [...organizations][0] : null;
}

async function assertNotExternalAccount(
  prisma: PrismaClient,
  where: { id: string } | { email: string },
) {
  if (await isExternalAccount(prisma, where)) {
    throw new APIError('FORBIDDEN', { message: EXTERNAL_ACCOUNT_MESSAGE });
  }
}

async function autoAcceptInvitations(
  prisma: PrismaClient,
  user: { id: string; email: string },
) {
  if (await isExternalAccount(prisma, { id: user.id })) return;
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

const SIGN_IN_PATHS = ['/sign-in/email', '/sign-in/username'];

async function findTargetMemberGlobalRole(
  prisma: PrismaClient,
  memberIdOrEmail: string,
) {
  const byId = await prisma.member.findUnique({
    where: { id: memberIdOrEmail },
    include: { user: { select: { role: true } } },
  });
  if (byId) return byId.user.role;

  const byEmail = await prisma.member.findFirst({
    where: { user: { email: memberIdOrEmail } },
    include: { user: { select: { role: true } } },
  });
  return byEmail?.user.role ?? null;
}

async function resolveSignInUser(
  prisma: PrismaClient,
  ctx: { path: string; body?: Record<string, unknown> },
) {
  if (ctx.path === '/sign-in/email') {
    const email = (ctx.body?.email as string | undefined)?.toLowerCase();
    if (!email) return null;
    return prisma.user.findUnique({ where: { email } });
  }
  if (ctx.path === '/sign-in/username') {
    const username = (ctx.body?.username as string | undefined)?.toLowerCase();
    if (!username) return null;
    return prisma.user.findUnique({ where: { username } });
  }
  return null;
}

export function createAuth(
  prisma: PrismaClient,
  mailer: MailPort,
  config: ConfigService,
) {
  const webUrl = config.get<string>('WEB_URL') ?? 'http://localhost:5173';
  const cookieDomain = config.get<string>('AUTH_COOKIE_DOMAIN')?.trim();
  const policyExpiresAt = async () => {
    const { sessionExpirationMinutes } = await getSystemSettings(prisma);
    return new Date(Date.now() + sessionExpirationMinutes * 60 * 1000);
  };

  const auth = betterAuth({
    secret: config.get<string>('BETTER_AUTH_SECRET'),
    baseURL: config.get<string>('BETTER_AUTH_URL'),
    basePath: '/api/auth',
    trustedOrigins: config.get<string>('TRUSTED_ORIGINS')?.split(',') ?? [
      webUrl,
    ],

    database: prismaAdapter(prisma, {
      provider: 'postgresql',
    }),

    advanced: {
      database: {
        generateId: false,
      },
      ...(cookieDomain
        ? {
            crossSubDomainCookies: {
              enabled: true,
              domain: cookieDomain,
            },
          }
        : {}),
    },

    session: {
      expiresIn: MAX_SESSION_MINUTES * 60,
      updateAge: 60 * 60,
      // evita un viaje a la base de datos en cada getSession
      cookieCache: { enabled: true, maxAge: 5 * 60 },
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
      minPasswordLength: 1,
      requireEmailVerification: false,
      sendResetPassword: async ({ user, url }) => {
        const role = (user as { role?: string | null }).role ?? '';
        if (role.split(',').includes('client')) {
          await mailer.sendClientPasswordReset(user.email, url, {
            organizationId: await singleClientOrganization(prisma, user.id),
          });
        } else {
          await mailer.sendResetPassword(user.email, url);
        }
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
        if (
          ctx.path === '/organization/update-member-role' ||
          ctx.path === '/organization/remove-member'
        ) {
          const target =
            ctx.path === '/organization/update-member-role'
              ? (ctx.body as { memberId?: string })?.memberId
              : (ctx.body as { memberIdOrEmail?: string })?.memberIdOrEmail;
          if (target) {
            const role = await findTargetMemberGlobalRole(prisma, target);
            if (role?.split(',').includes('superadmin')) {
              throw new APIError('FORBIDDEN', {
                message:
                  ctx.path === '/organization/update-member-role'
                    ? 'No puedes modificar el rol de un superadministrador.'
                    : 'No puedes eliminar a un superadministrador de la organización.',
              });
            }
          }
          return;
        }

        if (SIGN_IN_PATHS.includes(ctx.path)) {
          const user = await resolveSignInUser(prisma, ctx);
          if (user?.lockedUntil && user.lockedUntil > new Date()) {
            throw new APIError('TOO_MANY_REQUESTS', {
              message:
                'Cuenta bloqueada temporalmente por demasiados intentos fallidos.',
            });
          }
          if (
            user &&
            !user.emailVerified &&
            (user.role ?? '').split(',').includes('client')
          ) {
            throw new APIError('FORBIDDEN', {
              code: 'EMAIL_NOT_VERIFIED',
              message:
                'Debes verificar tu correo electrónico antes de ingresar. Revisa tu bandeja de entrada.',
            });
          }
          return;
        }

        const passwordByPath: Record<string, string | undefined> = {
          '/sign-up/email': (ctx.body as { password?: string })?.password,
          '/change-password': (ctx.body as { newPassword?: string })
            ?.newPassword,
          '/reset-password': (ctx.body as { newPassword?: string })
            ?.newPassword,
        };
        if (!(ctx.path in passwordByPath)) return;
        const password = passwordByPath[ctx.path];
        if (!password) return;
        const { passwordMinLength } = await getSystemSettings(prisma);
        const policyError = passwordPolicyError(password, passwordMinLength);
        if (policyError) {
          throw new APIError('BAD_REQUEST', { message: policyError });
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (!SIGN_IN_PATHS.includes(ctx.path)) return;
        const user = await resolveSignInUser(prisma, ctx);
        if (!user) return;
        const failed = ctx.context.returned instanceof APIError;
        if (failed) {
          const { maxLoginAttempts, lockoutWindowMinutes } =
            await getSystemSettings(prisma);
          const count = user.failedLoginCount + 1;
          await prisma.user.update({
            where: { id: user.id },
            data: {
              failedLoginCount: count,
              lockedUntil:
                count >= maxLoginAttempts
                  ? new Date(Date.now() + lockoutWindowMinutes * 60 * 1000)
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
    databaseHooks: {
      session: {
        create: {
          before: async (session) => ({
            data: { ...session, expiresAt: await policyExpiresAt() },
          }),
        },
        update: {
          before: async (session) => {
            if (!('expiresAt' in session)) return { data: session };
            return { data: { ...session, expiresAt: await policyExpiresAt() } };
          },
        },
      },
    },

    plugins: [
      twoFactor({
        issuer: 'Operations360',
      }),
      username(),

      admin({
        defaultRole: 'user',
        adminRoles: ['superadmin'],
        ac: globalAc,
        roles: {
          superadmin: superadminRole,
          client: clientRole,
          driver: driverRole,
        },
      }),
      organization({
        ac,
        roles: {
          admin: adminRole,
          member: memberRole,
          comercial: comercialRole,
          bascula: basculaRole,
        },
        creatorRole: 'admin',
        dynamicAccessControl: { enabled: true },
        schema: {
          organization: {
            additionalFields: {
              nit: { type: 'string', required: true, input: true },
            },
          },
        },
        organizationHooks: {
          beforeCreateOrganization: async ({ organization: org }) => {
            const nit = await resolveOrganizationNit(prisma, org.nit);
            return { data: { ...org, nit } };
          },
          afterCreateOrganization: async ({ organization: org }) => {
            await ensureStandardMeasurementUnits(prisma, org.id);
            await ensureStandardCatalogs(prisma, org.id);
            await ensureDefaultModules(prisma, org.id);
            await ensureOrderWorkflow(prisma, org.id);
          },
          beforeUpdateOrganization: async ({ organization: org, member }) => {
            if (org.nit === undefined) return;
            const nit = await resolveOrganizationNit(
              prisma,
              org.nit,
              member.organizationId,
            );
            return { data: { ...org, nit } };
          },
          beforeCreateInvitation: async ({ invitation }) => {
            await assertNotExternalAccount(prisma, { email: invitation.email });
          },
          beforeAcceptInvitation: async ({ user }) => {
            await assertNotExternalAccount(prisma, { id: user.id });
          },
          beforeAddMember: async ({ user }) => {
            await assertNotExternalAccount(prisma, { id: user.id });
          },
        },
        requireEmailVerificationOnInvitation: false,
        allowUserToCreateOrganization: (user) => {
          const role = (user as { role?: string | null }).role ?? '';
          return role.split(',').includes('superadmin');
        },
        sendInvitationEmail: async ({ email, id, organization }) => {
          await mailer.sendInvitationEmail(
            email,
            `${webUrl}/accept-invitation?id=${id}`,
            { organizationId: organization.id },
          );
        },
      }),
    ],
  });

  // Roles admin/member/comercial son de código, sin fila en
  // organizationRole, así que el merge aditivo nativo de better-auth no
  // puede reflejar overrides de permisos por organización (solo puede
  // sumar, nunca quitar). Si una org tiene overrides, resolvemos el check
  // nosotros mismos con el mismo criterio que better-auth (algún rol
  // asignado autoriza el permiso completo). Sin overrides, comportamiento
  // idéntico al nativo.
  const nativeHasPermission = auth.api.hasPermission.bind(auth.api);
  auth.api.hasPermission = (async (input) => {
    const { body, headers } = input;
    const session = await auth.api.getSession({ headers });
    const organizationId =
      body.organizationId ?? session?.session?.activeOrganizationId;
    if (!session || !organizationId) return nativeHasPermission(input);

    const permissionBody = body as {
      permissions?: Record<string, string[]>;
      permission?: Record<string, string[]>;
    };
    const requestedPermissions =
      permissionBody.permissions ?? permissionBody.permission;
    if (
      requestedPermissions &&
      !arePermissionsInEnabledModules(
        requestedPermissions,
        await getEnabledModules(prisma, organizationId as string),
      )
    ) {
      return { error: null, success: false };
    }

    const overrideRows = await prisma.rolePermissionOverride.findMany({
      where: { organizationId },
    });
    if (overrideRows.length === 0) return nativeHasPermission(input);

    const member = await prisma.member.findUnique({
      where: {
        organizationId_userId: { organizationId, userId: session.user.id },
      },
    });
    if (!member) return nativeHasPermission(input);

    const requested = requestedPermissions;
    if (!requested) return nativeHasPermission(input);

    const overrides = new Map<BuiltInRoleName, Record<string, string[]>>(
      overrideRows
        .filter((row) => isBuiltInRoleName(row.role))
        .map((row) => [
          row.role as BuiltInRoleName,
          JSON.parse(row.permission) as Record<string, string[]>,
        ]),
    );
    const customRoles = await prisma.organizationRole.findMany({
      where: { organizationId },
    });
    const effectiveRoles = await getEffectiveRoles(
      prisma,
      organizationId,
      customRoles,
      overrides,
    );
    const roleNames = member.role.split(',').map((r) => r.trim());
    const success = roleNames.some((name) => {
      const effective = effectiveRoles.find((r) => r.name === name);
      if (!effective) return false;
      return (
        ac.newRole(effective.permission).authorize(requested)?.success === true
      );
    });
    return { error: null, success };
  }) as typeof auth.api.hasPermission;

  return auth;
}

export type Auth = ReturnType<typeof createAuth>;
