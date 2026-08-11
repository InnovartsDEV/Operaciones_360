import { z } from 'zod';
import type { WasteRequestStatus } from '../entities/waste-request';
import { NIT_DOCUMENT_TYPE_CODE } from '../const/waste-request-catalogs';

export const wasteRequestChannelSchema = z.enum(['PUBLIC', 'INTERNAL']);
export type WasteRequestChannelInput = z.infer<typeof wasteRequestChannelSchema>;

export const wasteRequestPaymentTermsSchema = z.enum(['CONTADO', 'CREDITO']);
export type WasteRequestPaymentTermsInput = z.infer<typeof wasteRequestPaymentTermsSchema>;

export const wasteRequestStatusSchema = z.enum([
    'PENDIENTE',
    'PROGRAMADA',
    'PENDIENTE_VALIDACION_CARTERA',
    'RETENIDA_CARTERA',
    'PENDIENTE_VALIDACION_CLIENTE',
    'PENDIENTE_COTIZACION',
    'COTIZADA',
    'ACEPTADA_CLIENTE',
    'RECHAZADA_CLIENTE',
]);
export type WasteRequestStatusInput = z.infer<typeof wasteRequestStatusSchema>;

// Legal manual transitions for the analyst board. System/client-only
// statuses are never a manual destination — only resolveStatus (RN-07,
// cliente nuevo) or the dedicated actions (revalidar cliente, respuesta del
// cliente en el portal) assign them: PENDIENTE_VALIDACION_CARTERA,
// PENDIENTE_VALIDACION_CLIENTE, ACEPTADA_CLIENTE, RECHAZADA_CLIENTE.
export const WASTE_REQUEST_STATUS_TRANSITIONS: Record<
    WasteRequestStatus,
    WasteRequestStatus[]
> = {
    PENDIENTE: ['PROGRAMADA', 'RETENIDA_CARTERA', 'PENDIENTE_COTIZACION'],
    PROGRAMADA: ['PENDIENTE', 'RETENIDA_CARTERA', 'PENDIENTE_COTIZACION'],
    PENDIENTE_VALIDACION_CARTERA: ['PENDIENTE', 'PROGRAMADA', 'RETENIDA_CARTERA'],
    RETENIDA_CARTERA: ['PENDIENTE', 'PROGRAMADA'],
    PENDIENTE_VALIDACION_CLIENTE: [],
    // COTIZADA exige un documento de cotización ya subido (validado server-side).
    PENDIENTE_COTIZACION: ['PENDIENTE', 'PROGRAMADA', 'COTIZADA'],
    COTIZADA: [],
    ACEPTADA_CLIENTE: ['PROGRAMADA', 'PENDIENTE'],
    RECHAZADA_CLIENTE: ['PENDIENTE_COTIZACION'],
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
    tariffId: z.string().nullable().optional(),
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
    paymentTerms: wasteRequestPaymentTermsSchema.default('CONTADO'),
    creditStudyAuthorized: z.boolean().default(false),
});

// RN-01 (NUAP obligatorio si es empresa prestadora — A1/E2), RN-02 (dirección
// y frecuencia obligatorias si requiere transporte — A2/E3) y "Autorizo el
// Estudio de Crédito" obligatorio cuando paymentTerms no es CONTADO (tabla
// de campos del CU-01).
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
        if (data.paymentTerms !== 'CONTADO' && !data.creditStudyAuthorized) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['creditStudyAuthorized'],
                message: 'Debe autorizar el estudio de crédito cuando la condición de pago no es de contado.',
            });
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

export const updateWasteRequestNotificationSettingsSchema = z.object({
    commercialEmails: z.array(z.string().email()).max(10),
    accountingEmails: z.array(z.string().email()).max(10),
});
export type UpdateWasteRequestNotificationSettings = z.infer<
    typeof updateWasteRequestNotificationSettingsSchema
>;

export const clientRespondWasteRequestSchema = z
    .object({
        decision: z.enum(['ACEPTADA_CLIENTE', 'RECHAZADA_CLIENTE']),
        reason: z.string().trim().max(500).optional(),
    })
    .refine((data) => data.decision !== 'RECHAZADA_CLIENTE' || !!data.reason?.trim(), {
        message: 'Debe indicar un motivo de rechazo.',
        path: ['reason'],
    });
export type ClientRespondWasteRequest = z.infer<typeof clientRespondWasteRequestSchema>;
