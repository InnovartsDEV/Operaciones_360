import { z } from 'zod';
import { PARAMETER_LIST_MAX_LIMIT, PARAMETER_LIST_MAX_PAGE_SIZE } from './parameter';
import { patchSchemaOf } from '../lib/patch-schema';

export const createWasteTypeSchema = z.object({
    code: z.string().trim().min(1),
    name: z.string().trim().min(1),
    description: z.string().nullish(),
    codigoRespel: z.string().trim().nullish(),
    peligroso: z.boolean().default(false),
    ordinario: z.boolean().default(false),
    defaultMeasurementUnitId: z.string().nullish(),
    lockMeasurementUnit: z.boolean().default(false),
    active: z.boolean().default(true),
});
export type CreateWasteType = z.infer<typeof createWasteTypeSchema>;

export const updateWasteTypeSchema = patchSchemaOf(createWasteTypeSchema);
export type UpdateWasteType = z.infer<typeof updateWasteTypeSchema>;

export const setWasteTypeActiveSchema = z.object({ active: z.boolean() });
export type SetWasteTypeActive = z.infer<typeof setWasteTypeActiveSchema>;

const WASTE_TYPE_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const WASTE_TYPE_LIST_DEFAULT_LIMIT = 20;

const wasteTypeIdsSchema = z
    .string()
    .transform((value) =>
        value
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean),
    )
    .pipe(z.array(z.string().regex(WASTE_TYPE_UUID_PATTERN, 'Identificador no válido.')).max(PARAMETER_LIST_MAX_LIMIT));

export const wasteTypeListQuerySchema = z.object({
    active: z
        .enum(['true', 'false'])
        .transform((value) => value === 'true')
        .optional(),
    search: z.string().trim().max(100).optional(),
    respelCode: z.string().trim().max(50).optional(),
    classification: z.enum(['RESPEL', 'ORDINARIO', 'UNCLASSIFIED']).optional(),
    ids: wasteTypeIdsSchema.optional(),
    sort: z.enum(['name', 'createdAt']).default('name'),
    limit: z.coerce.number().int().min(1).max(PARAMETER_LIST_MAX_PAGE_SIZE).default(WASTE_TYPE_LIST_DEFAULT_LIMIT),
    offset: z.coerce.number().int().min(0).default(0),
});
export type WasteTypeListQuery = z.infer<typeof wasteTypeListQuerySchema>;
