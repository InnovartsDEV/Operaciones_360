import { z } from 'zod';
import { attributeValueTypeSchema, selectOptionSchema } from './common';
import { patchSchemaOf } from '../lib/patch-schema';

export const createParameterTypeAttributeSchema = z.object({
    name: z.string().min(1),
    label: z.string().min(1),
    type: attributeValueTypeSchema,
    required: z.boolean().default(false),
    displayOrder: z.number().int().min(0).default(0),
    options: z.array(selectOptionSchema).nullish(),
});
export type CreateParameterTypeAttribute = z.infer<typeof createParameterTypeAttributeSchema>;

export const createParameterTypeSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullish(),
    attributeDefinitions: z.array(createParameterTypeAttributeSchema).default([]),
});
export type CreateParameterType = z.infer<typeof createParameterTypeSchema>;

export const updateParameterTypeSchema = patchSchemaOf(createParameterTypeSchema);
export type UpdateParameterType = z.infer<typeof updateParameterTypeSchema>;
