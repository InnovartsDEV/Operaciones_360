import { z } from 'zod';

export const createDriverSchema = z.object({
    name: z.string().min(1),
    email: z.string().email(),
    phone: z.string().nullish(),
    typeDocument: z.string().min(1),
    numberDocument: z.string().min(1),
    companyId: z.string().nullish(),
});
export type CreateDriver = z.infer<typeof createDriverSchema>;

export const updateDriverSchema = createDriverSchema.partial();
export type UpdateDriver = z.infer<typeof updateDriverSchema>;

export const setDriverActiveSchema = z.object({ isActive: z.boolean() });
export type SetDriverActive = z.infer<typeof setDriverActiveSchema>;
