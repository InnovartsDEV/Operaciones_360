import { z } from 'zod';

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const updateSiesaSettingsSchema = z.object({
    enabled: z.boolean().optional(),
    baseUrl: z
        .string()
        .trim()
        .max(500)
        .regex(/^https?:\/\/\S+$/i, 'La URL de Siesa debe empezar por http:// o https://.')
        .nullable()
        .optional(),
    idCompania: optionalText(50),
    conniKey: optionalText(500),
    conniToken: optionalText(2000),
    clientsQueryDescription: optionalText(200),
    accountStatementQueryDescription: optionalText(200),
    clientNitField: optionalText(100),
    timeoutMs: z.number().int().min(1000).max(300000).optional(),
});
export type UpdateSiesaSettings = z.infer<typeof updateSiesaSettingsSchema>;

const selectedTemplateSchema = z.object({
    templateId: z.string().trim().min(1).max(100),
    code: z.string().trim().max(100).nullable().optional(),
    name: z.string().trim().max(200).nullable().optional(),
    serie: z.string().trim().max(50).nullable().optional(),
});

export const updateTemplateEngineSettingsSchema = z.object({
    apiKey: z.string().trim().max(500).nullable().optional(),
    templates: z
        .object({
            QUOTE: selectedTemplateSchema.nullable().optional(),
            CONTRACT: selectedTemplateSchema.nullable().optional(),
            CONTRACT_FULL_CYCLE: selectedTemplateSchema.nullable().optional(),
            CONTRACT_DISPOSAL: selectedTemplateSchema.nullable().optional(),
        })
        .optional(),
});
export type UpdateTemplateEngineSettings = z.infer<typeof updateTemplateEngineSettingsSchema>;

export const listTemplateEngineTemplatesSchema = z.object({
    apiKey: z.string().trim().max(500).nullable().optional(),
});
