import { randomBytes } from 'crypto';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../modules/platform/prisma/prisma.service';

const RESET_PASSWORD_TOKEN_TTL_SECONDS = 3600;

export async function createResetPasswordLink(
  prisma: PrismaService,
  config: ConfigService,
  userId: string,
): Promise<string> {
  const webUrl = config.get<string>('WEB_URL') ?? 'http://localhost:5173';
  const authBaseUrl = (
    config.get<string>('BETTER_AUTH_URL') ?? 'http://localhost:3000'
  ).replace(/\/+$/, '');
  const token = randomBytes(18).toString('base64url');
  const expiresAt = new Date(
    Date.now() + RESET_PASSWORD_TOKEN_TTL_SECONDS * 1000,
  );
  await prisma.verification.create({
    data: {
      identifier: `reset-password:${token}`,
      value: userId,
      expiresAt,
    },
  });
  const callbackURL = encodeURIComponent(`${webUrl}/reset-password`);
  return `${authBaseUrl}/api/auth/reset-password/${token}?callbackURL=${callbackURL}`;
}
