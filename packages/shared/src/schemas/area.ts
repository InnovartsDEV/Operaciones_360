import { z } from 'zod';
import { patchSchemaOf } from '../lib/patch-schema';


export const createAreaSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullish(),
    parentId: z.string().nullish(),
    active: z.boolean().default(true),
});
export type CreateArea = z.infer<typeof createAreaSchema>;

export const updateAreaSchema = patchSchemaOf(createAreaSchema);
export type UpdateArea = z.infer<typeof updateAreaSchema>;

export const setAreaActiveSchema = z.object({ active: z.boolean() });
export type SetAreaActive = z.infer<typeof setAreaActiveSchema>;
