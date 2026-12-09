import { z } from 'zod';
import { NIT_DOCUMENT_TYPE_CODE } from '../const/waste-request-catalogs';
import { normalizeDocumentNumber } from '../lib/document-number';

export const GENERATOR_DOCUMENT_TAKEN_MESSAGE = 'Ya existe otro generador con ese documento.';
export const GENERATOR_NOT_ALLOWED_MESSAGE = 'El generador no está asociado al cliente o está inactivo.';

export function normalizeGeneratorDocument(documentTypeCode: string | null | undefined, raw: string): string {
    if (documentTypeCode === NIT_DOCUMENT_TYPE_CODE) return normalizeDocumentNumber(raw);
    return raw.trim().replace(/[.\s]/g, '').toUpperCase();
}

export const createGeneratorSchema = z.object({
    name: z.string().trim().min(1, 'Ingresa el nombre o razón social del generador.').max(200),
    documentTypeId: z.string().min(1, 'Selecciona el tipo de documento.'),
    documentNumber: z.string().trim().min(1, 'Ingresa el número de identificación.').max(50),
});
export type CreateGenerator = z.infer<typeof createGeneratorSchema>;

export const updateGeneratorSchema = createGeneratorSchema.partial();
export type UpdateGenerator = z.infer<typeof updateGeneratorSchema>;

export const setGeneratorActiveSchema = z.object({ active: z.boolean() });
export type SetGeneratorActive = z.infer<typeof setGeneratorActiveSchema>;

export const generatorIdsSchema = z
    .array(z.string().min(1))
    .max(50)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Hay generadores repetidos.' });
