import { z } from 'zod';
import { selectOptionSchema } from './common';
import { LONG_TEXT_MAX_LENGTH, SHORT_TEXT_MAX_LENGTH, safeText } from '../lib/safe-text';

export const formFieldTypeSchema = z.enum([
    'SHORT_TEXT',
    'LONG_TEXT',
    'NUMBER',
    'EMAIL',
    'SELECT',
    'MULTI_SELECT',
    'RADIO',
    'DATE',
    'FILE',
    'SECTION',
    'STATIC_TEXT',
]);
export type FormFieldType = z.infer<typeof formFieldTypeSchema>;

const choiceConfigSchema = z.object({
    options: z.array(selectOptionSchema).min(1),
    allowOther: z.boolean().default(false),
});

export const fieldConfigSchemas = {
    SHORT_TEXT: z.object({
        maxLength: z.number().int().positive().max(SHORT_TEXT_MAX_LENGTH).optional(),
    }),
    LONG_TEXT: z.object({
        maxLength: z.number().int().positive().max(LONG_TEXT_MAX_LENGTH).optional(),
    }),
    NUMBER: z.object({
        min: z.number().optional(),
        max: z.number().optional(),
        step: z.number().positive().optional(),
    }),
    EMAIL: z.object({}),
    SELECT: choiceConfigSchema,
    MULTI_SELECT: choiceConfigSchema.extend({
        minSelected: z.number().int().min(0).optional(),
        maxSelected: z.number().int().min(1).optional(),
    }),
    RADIO: choiceConfigSchema,
    DATE: z.object({
        minDate: z.string().optional(),
        maxDate: z.string().optional(),
    }),
    FILE: z.object({
        maxSizeMb: z.number().positive().default(10),
        accept: z.array(z.string()).optional(),
    }),
    SECTION: z.object({ description: safeText(500).optional() }),
    STATIC_TEXT: z.object({ content: safeText(LONG_TEXT_MAX_LENGTH, 1) }),
} as const satisfies Record<FormFieldType, z.ZodTypeAny>;

// Fields that don't collect an answer — excluded from submission/answer schemas.
export const NON_ANSWERABLE_FIELD_TYPES = ['SECTION', 'STATIC_TEXT'] as const;

const fieldKeySchema = z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'key must start with a letter and contain only letters, numbers, underscores');

function withConfigValidation<T extends z.ZodTypeAny>(schema: T) {
    return schema.superRefine((val: any, ctx) => {
        const configSchema = fieldConfigSchemas[val.type as FormFieldType];
        const result = configSchema.safeParse(val.config);
        if (!result.success) {
            for (const issue of result.error.issues) {
                ctx.addIssue({ ...issue, path: ['config', ...issue.path] });
            }
        }
    });
}

export const createFormFieldSchema = withConfigValidation(
    z.object({
        key: fieldKeySchema,
        type: formFieldTypeSchema,
        label: safeText(150, 1),
        helpText: safeText(300).nullish(),
        required: z.boolean().default(false),
        config: z.record(z.string(), z.unknown()).default({}),
    }),
);
export type CreateFormField = z.infer<typeof createFormFieldSchema>;

export const updateFormFieldSchema = withConfigValidation(
    z.object({
        key: fieldKeySchema,
        type: formFieldTypeSchema,
        label: safeText(150, 1),
        helpText: safeText(300).nullish(),
        required: z.boolean().default(false),
        config: z.record(z.string(), z.unknown()).default({}),
    }),
);
export type UpdateFormField = z.infer<typeof updateFormFieldSchema>;

export const reorderFormFieldsSchema = z.object({
    fieldIds: z.array(z.string().min(1)).min(1),
});
export type ReorderFormFields = z.infer<typeof reorderFormFieldsSchema>;
