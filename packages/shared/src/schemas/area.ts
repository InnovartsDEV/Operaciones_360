import { z } from 'zod';


export const createAreaSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullish(),
    parentId: z.string().nullish(),
    active: z.boolean().default(true),
});
export type CreateArea = z.infer<typeof createAreaSchema>;

export const updateAreaSchema = createAreaSchema.partial();
export type UpdateArea = z.infer<typeof updateAreaSchema>;

export const setAreaActiveSchema = z.object({ active: z.boolean() });
export type SetAreaActive = z.infer<typeof setAreaActiveSchema>;
