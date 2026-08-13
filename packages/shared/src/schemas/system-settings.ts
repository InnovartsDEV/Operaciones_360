import { z } from 'zod';

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'El color debe ser un hex válido (#rrggbb).');

export const updateSystemSettingsSchema = z.object({
    maxLoginAttempts: z.coerce.number().int().min(1).optional(),
    lockoutWindowMinutes: z.coerce.number().int().min(1).optional(),
    sessionExpirationMinutes: z.coerce.number().int().min(1).optional(),
    passwordMinLength: z.coerce.number().int().min(4).optional(),
    authGradientFrom: hexColor.optional(),
    authGradientTo: hexColor.optional(),
    particleColor: hexColor.optional(),
});
export type UpdateSystemSettings = z.infer<typeof updateSystemSettingsSchema>;
