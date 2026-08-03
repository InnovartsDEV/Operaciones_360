import { z } from 'zod';
import { attributeValueTypeSchema, selectOptionSchema } from './common';

export const createParameterTypeAttributeSchema = z.object({
    name: z.string().min(1),
    label: z.string().min(1),
    type: attributeValueTypeSchema,
    required: z.boolean().default(false),
    displayOrder: z.number().int().min(0).default(0),
    options: z.array(selectOptionSchema).nullish(),
});
export type CreateParameterTypeAttribute = z.infer<typeof createParameterTypeAttributeSchema>;

// organizationId/isSystem are not client-settable: the server derives
// organizationId from the caller's active organization and isSystem is
// always false for org-created types.
export const createParameterTypeSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullish(),
    attributeDefinitions: z.array(createParameterTypeAttributeSchema).default([]),
});
export type CreateParameterType = z.infer<typeof createParameterTypeSchema>;

export const updateParameterTypeSchema = createParameterTypeSchema.partial();
export type UpdateParameterType = z.infer<typeof updateParameterTypeSchema>;
