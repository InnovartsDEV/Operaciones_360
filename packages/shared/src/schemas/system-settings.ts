import { z } from 'zod';

export const updateSystemSettingsSchema = z.object({
    maxLoginAttempts: z.coerce.number().int().min(1).optional(),
    lockoutWindowMinutes: z.coerce.number().int().min(1).optional(),
    sessionExpirationMinutes: z.coerce.number().int().min(1).optional(),
    passwordMinLength: z.coerce.number().int().min(4).optional(),
});
export type UpdateSystemSettings = z.infer<typeof updateSystemSettingsSchema>;
