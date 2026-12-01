import { z } from 'zod';
import { patchSchemaOf } from '../lib/patch-schema';

export const createParameterSchema = z.object({
    parameterTypeId: z.string().min(1),
    code: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullish(),
    active: z.boolean().default(true),
    attributes: z.record(z.string(), z.unknown()).default({}),
});
export type CreateParameter = z.infer<typeof createParameterSchema>;

export const updateParameterSchema = patchSchemaOf(createParameterSchema);
export type UpdateParameter = z.infer<typeof updateParameterSchema>;

export const setParameterActiveSchema = z.object({ active: z.boolean() });
export type SetParameterActive = z.infer<typeof setParameterActiveSchema>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PARAMETER_LIST_MAX_LIMIT = 100;

export const PARAMETER_LIST_MAX_PAGE_SIZE = 500;

const parameterIdsSchema = z
    .string()
    .transform((value) =>
        value
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean),
    )
    .pipe(z.array(z.string().regex(UUID_PATTERN, 'Identificador no válido.')).max(PARAMETER_LIST_MAX_LIMIT));

export const parameterListQuerySchema = z
    .object({
        parameterTypeId: z.string().regex(UUID_PATTERN, 'Tipo de parámetro no válido.').optional(),
        parameterTypeCode: z.string().trim().min(1).max(100).optional(),
        active: z
            .enum(['true', 'false'])
            .transform((value) => value === 'true')
            .optional(),
        search: z.string().trim().max(100).optional(),
        ids: parameterIdsSchema.optional(),
        sort: z.enum(['createdAt', 'name']).optional(),
        limit: z.coerce.number().int().min(1).max(PARAMETER_LIST_MAX_PAGE_SIZE).optional(),
        offset: z.coerce.number().int().min(0).optional(),
    })
    .refine((query) => !(query.parameterTypeId && query.parameterTypeCode), {
        message: 'Indica parameterTypeId o parameterTypeCode, no ambos.',
        path: ['parameterTypeCode'],
    });
export type ParameterListQuery = z.infer<typeof parameterListQuerySchema>;
