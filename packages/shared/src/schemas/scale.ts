import { z } from 'zod';

export const createScaleSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    maxCapacity: z.coerce.number().int().nonnegative().nullish(),
    disposalSiteId: z.string().min(1),
    active: z.boolean().default(true),
});
export type CreateScale = z.infer<typeof createScaleSchema>;

export const updateScaleSchema = createScaleSchema.partial();
export type UpdateScale = z.infer<typeof updateScaleSchema>;

export const setScaleActiveSchema = z.object({ active: z.boolean() });
export type SetScaleActive = z.infer<typeof setScaleActiveSchema>;
