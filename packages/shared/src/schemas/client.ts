import { z } from 'zod';

export const createClientSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    creditStatus: z.string().min(1).default('AL_DIA'),
    active: z.boolean().default(true),
});
export type CreateClient = z.infer<typeof createClientSchema>;

export const updateClientSchema = createClientSchema.partial();
export type UpdateClient = z.infer<typeof updateClientSchema>;

export const setClientActiveSchema = z.object({ active: z.boolean() });
export type SetClientActive = z.infer<typeof setClientActiveSchema>;
