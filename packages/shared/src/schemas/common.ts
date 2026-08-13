import { z } from 'zod';

export const attributeValueTypeSchema = z.enum(['STRING', 'NUMBER', 'BOOLEAN', 'DATE', 'SELECT', 'FILE']);
export type AttributeValueType = z.infer<typeof attributeValueTypeSchema>;

export const selectOptionSchema = z.object({
    value: z.string(),
    label: z.string(),
});
export type SelectOption = z.infer<typeof selectOptionSchema>;
