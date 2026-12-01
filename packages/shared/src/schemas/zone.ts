import { z } from 'zod';
import { patchSchemaOf } from '../lib/patch-schema';

export const createZoneSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullish(),
    boundary: z.string().nullish(),
    parentId: z.string().nullish(),
    active: z.boolean().default(true),
});
export type CreateZone = z.infer<typeof createZoneSchema>;

export const updateZoneSchema = patchSchemaOf(createZoneSchema);
export type UpdateZone = z.infer<typeof updateZoneSchema>;

export const setZoneActiveSchema = z.object({ active: z.boolean() });
export type SetZoneActive = z.infer<typeof setZoneActiveSchema>;
