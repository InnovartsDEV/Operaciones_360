import { z } from 'zod';
import type { WasteRequestStatus } from '../entities/waste-request';
import { NIT_DOCUMENT_TYPE_CODE } from '../const/waste-request-catalogs';

export const wasteRequestChannelSchema = z.enum(['PUBLIC', 'INTERNAL']);
export type WasteRequestChannelInput = z.infer<typeof wasteRequestChannelSchema>;

export const wasteRequestStatusSchema = z.enum([
    'PENDIENTE',
    'PROGRAMADA',
    'PENDIENTE_VALIDACION_CARTERA',
    'RETENIDA_CARTERA',
]);
export type WasteRequestStatusInput = z.infer<typeof wasteRequestStatusSchema>;

// Legal manual transitions for the analyst board. PENDIENTE_VALIDACION_CARTERA
// is never a manual destination — only resolveStatus assigns it (RN-07).
export const WASTE_REQUEST_STATUS_TRANSITIONS: Record<
    WasteRequestStatus,
    WasteRequestStatus[]
> = {
    PENDIENTE: ['PROGRAMADA', 'RETENIDA_CARTERA'],
    PROGRAMADA: ['PENDIENTE', 'RETENIDA_CARTERA'],
    PENDIENTE_VALIDACION_CARTERA: ['PENDIENTE', 'PROGRAMADA', 'RETENIDA_CARTERA'],
    RETENIDA_CARTERA: ['PENDIENTE', 'PROGRAMADA'],
};

export const updateWasteRequestStatusSchema = z.object({
    status: wasteRequestStatusSchema,
    reason: z.string().trim().min(1).max(500).optional(),
});
export type UpdateWasteRequestStatus = z.infer<typeof updateWasteRequestStatusSchema>;

export const RUT_REQUIRED_MESSAGE =
    'El RUT es obligatorio cuando el tipo de documento es NIT.';

// const (not function declaration) — safer CJS named-export interop for Vite.
export const isRutRequired = (
    documentTypeCode: string | null | undefined,
): boolean => documentTypeCode === NIT_DOCUMENT_TYPE_CODE;

// Base fields captured by the form on both channels (public and internal) —
// status/channel/clientId/folio are computed server-side, never part of the input.
const wasteRequestFieldsSchema = z.object({
    requesterDocumentTypeId: z.string().min(1),
    requesterDocumentNumber: z.string().min(1),
    requesterRut: z.string().max(20).nullable().optional(),
    requesterName: z.string().min(1),
    requesterEmail: z.string().email(),
    requesterPhone: z.string().min(1),
    isPublicUtility: z.boolean().default(false),
    nuapCode: z.string().min(1).nullable().optional(),
    wasteTypeId: z.string().min(1),
    approximateQuantity: z.number().positive(),
    measurementUnitId: z.string().min(1),
    requiresTransport: z.boolean().default(false),
    vehicleTypeId: z.string().nullable().optional(),
    pickupAddress: z.string().min(1).nullable().optional(),
    pickupFrequencyId: z.string().nullable().optional(),
    observations: z.string().max(1000).nullable().optional(),
    dataProcessingAccepted: z
        .boolean()
        .refine((value) => value === true, {
            message: 'Debe aceptar el Tratamiento de Datos Personales.',
        }),
    creditStudyAuthorized: z.boolean().default(false),
});

// RN-01 (NUAP obligatorio si es empresa prestadora — A1/E2) y RN-02 (dirección
// y frecuencia obligatorias si requiere transporte — A2/E3).
function applyWasteRequestRules<T extends typeof wasteRequestFieldsSchema>(schema: T) {
    return schema.superRefine((data, ctx) => {
        if (data.isPublicUtility && !data.nuapCode) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['nuapCode'],
                message: 'El código NUAP es obligatorio para empresas prestadoras de servicios públicos.',
            });
        }
        if (data.requiresTransport) {
            if (!data.pickupAddress) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['pickupAddress'],
                    message: 'La dirección de recolección es obligatoria cuando se requiere transporte.',
                });
            }
            if (!data.pickupFrequencyId) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['pickupFrequencyId'],
                    message: 'La frecuencia de recolección es obligatoria cuando se requiere transporte.',
                });
            }
        }
    });
}

// Same shape on both channels — the public form and the analyst's internal
// form capture identical fields; only the transport (auth vs. anonymous) differs.
export const createWasteRequestSchema = applyWasteRequestRules(wasteRequestFieldsSchema);
export type CreateWasteRequest = z.infer<typeof createWasteRequestSchema>;

export const publicCreateWasteRequestSchema = createWasteRequestSchema;
export type PublicCreateWasteRequest = z.infer<typeof publicCreateWasteRequestSchema>;

// POST body (not GET) — the NIT is personal data and must not land in query
// strings or access logs.
export const wasteRequestPrecheckSchema = z.object({
    documentNumber: z.string().min(1),
});
export type WasteRequestPrecheck = z.infer<typeof wasteRequestPrecheckSchema>;

export const createWasteRequestDraftSchema = z.object({
    documentNumber: z.string().min(1),
});
export type CreateWasteRequestDraft = z.infer<typeof createWasteRequestDraftSchema>;
