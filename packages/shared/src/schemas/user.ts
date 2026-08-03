import { z } from 'zod';

export const banUserSchema = z.object({
    banReason: z.string().nullish(),
    banExpiresIn: z.number().int().positive().nullish(),
});
export type BanUser = z.infer<typeof banUserSchema>;
