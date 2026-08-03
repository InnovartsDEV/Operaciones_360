import type { PrismaClient } from '@prisma/client';

type CachedSettings = {
  maxLoginAttempts: number;
  lockoutWindowMinutes: number;
  sessionExpirationMinutes: number;
  passwordMinLength: number;
};

const DEFAULTS: CachedSettings = {
  maxLoginAttempts: 5,
  lockoutWindowMinutes: 15,
  sessionExpirationMinutes: 30,
  passwordMinLength: 8,
};

const TTL_MS = 30_000;
let cache: { value: CachedSettings; expiresAt: number } | null = null;


export async function getSystemSettings(
  prisma: PrismaClient,
): Promise<CachedSettings> {
  if (cache && cache.expiresAt > Date.now()) return cache.value;

  const row = await prisma.systemSettings.findUnique({
    where: { id: 'singleton' },
  });
  const value: CachedSettings = row
    ? {
        maxLoginAttempts: row.maxLoginAttempts,
        lockoutWindowMinutes: row.lockoutWindowMinutes,
        sessionExpirationMinutes: row.sessionExpirationMinutes,
        passwordMinLength: row.passwordMinLength,
      }
    : DEFAULTS;

  cache = { value, expiresAt: Date.now() + TTL_MS };
  return value;
}
