import { z } from 'zod';

// organizationId is not client-settable: the server derives it from the
// caller's active organization.
export const createParameterSchema = z.object({
    parameterTypeId: z.string().min(1),
    code: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullish(),
    active: z.boolean().default(true),
    attributes: z.record(z.string(), z.unknown()).default({}),
});
export type CreateParameter = z.infer<typeof createParameterSchema>;

export const updateParameterSchema = createParameterSchema.partial();
export type UpdateParameter = z.infer<typeof updateParameterSchema>;

export const setParameterActiveSchema = z.object({ active: z.boolean() });
export type SetParameterActive = z.infer<typeof setParameterActiveSchema>;
