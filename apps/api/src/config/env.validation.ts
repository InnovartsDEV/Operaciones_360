import { Logger } from '@nestjs/common';
import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  BETTER_AUTH_SECRET: z.string().min(1, 'BETTER_AUTH_SECRET is required'),
  BETTER_AUTH_URL: z.string().min(1, 'BETTER_AUTH_URL is required'),
  WEB_URL: z.string().min(1, 'WEB_URL is required'),
  TRUSTED_ORIGINS: z.string().min(1, 'TRUSTED_ORIGINS is required'),
  SMTP_HOST: z.string().min(1, 'SMTP_HOST is required'),
  SMTP_PORT: z.coerce.number().int().positive(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().min(1, 'MAIL_FROM is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
});

export function validateEnv(config: Record<string, unknown>) {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const logger = new Logger('EnvValidation');
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    logger.error(`Invalid environment configuration:\n${issues}`);
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return config;
}
