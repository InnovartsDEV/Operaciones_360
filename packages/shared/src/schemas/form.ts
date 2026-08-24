import { z } from 'zod';

export const createFormSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullish(),
});
export type CreateForm = z.infer<typeof createFormSchema>;

export const updateFormSchema = z.object({
    name: z.string().min(1).optional(),
    description: z.string().nullish(),
});
export type UpdateForm = z.infer<typeof updateFormSchema>;

export const setFormActiveSchema = z.object({ active: z.boolean() });
export type SetFormActive = z.infer<typeof setFormActiveSchema>;
