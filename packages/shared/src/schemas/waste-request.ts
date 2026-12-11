import { z } from 'zod';
import type { WasteRequestStatus } from '../entities/waste-request';
import { NIT_DOCUMENT_TYPE_CODE } from '../const/waste-request-catalogs';
import { getCitiesByDepartment } from '../const/colombia-divipola';
import { clientDeliveryWindowPlanSchema, wasteRequestDeliverySchema } from './client-fleet';
import { generatorIdsSchema } from './generator';

export const wasteRequestChannelSchema = z.enum(['PORTAL', 'INTERNAL']);
export type WasteRequestChannelInput = z.infer<typeof wasteRequestChannelSchema>;

export const wasteRequestPaymentTermsSchema = z.enum(['CONTADO', 'CREDITO']);
export type WasteRequestPaymentTermsInput = z.infer<typeof wasteRequestPaymentTermsSchema>;

export const wasteRequestContractTypeSchema = z.enum(['PUBLIC', 'PRIVATE', 'MIXTO']);
export type WasteRequestContractTypeInput = z.infer<typeof wasteRequestContractTypeSchema>;

export const wasteRequestStatusSchema = z.enum([
    'PENDIENTE',
    'BLOQUEADA',
    'PENDIENTE_COTIZACION',
    'COTIZADA',
    'PROGRAMADA',
    'EN_EJECUCION',
    'PENDIENTE_CREACION_SIESA',
    'RECHAZADA_CLIENTE',
    'CERRADA',
    'RECHAZADA',
]);
export type WasteRequestStatusInput = z.infer<typeof wasteRequestStatusSchema>;

export const WASTE_REQUEST_STATUS_TRANSITIONS: Record<
    WasteRequestStatus,
    WasteRequestStatus[]
> = {
    PENDIENTE: ['BLOQUEADA', 'PENDIENTE_COTIZACION', 'CERRADA', 'RECHAZADA'],
    BLOQUEADA: ['PENDIENTE_COTIZACION', 'PROGRAMADA', 'CERRADA', 'RECHAZADA'],
    PENDIENTE_COTIZACION: ['COTIZADA', 'CERRADA', 'RECHAZADA'],
    COTIZADA: ['CERRADA', 'RECHAZADA'],
    PROGRAMADA: ['PENDIENTE_COTIZACION', 'EN_EJECUCION', 'CERRADA', 'RECHAZADA'],
    EN_EJECUCION: ['CERRADA'],
    PENDIENTE_CREACION_SIESA: ['CERRADA', 'RECHAZADA'],
    RECHAZADA_CLIENTE: ['PENDIENTE_COTIZACION', 'RECHAZADA'],
    CERRADA: ['PENDIENTE_COTIZACION'],
    RECHAZADA: [],
};

export const WASTE_REQUEST_SYSTEM_ONLY_STATUSES: WasteRequestStatus[] = ['COTIZADA', 'PENDIENTE_CREACION_SIESA', 'EN_EJECUCION'];

export const WASTE_REQUEST_IN_PROGRESS_STATUSES: WasteRequestStatus[] = ['PROGRAMADA', 'EN_EJECUCION'];

export function isWasteRequestInProgress(status: WasteRequestStatus): boolean {
    return WASTE_REQUEST_IN_PROGRESS_STATUSES.includes(status);
}

export const WASTE_REQUEST_CONDITIONAL_MANUAL_STATUSES: WasteRequestStatus[] = ['PROGRAMADA'];

export type WasteRequestStatusOptions = { quotesEnabled?: boolean };

export function wasteRequestStatusTransitions(
    from: WasteRequestStatus,
    options: WasteRequestStatusOptions = {},
): WasteRequestStatus[] {
    const base = WASTE_REQUEST_STATUS_TRANSITIONS[from] ?? [];
    if (options.quotesEnabled !== false) return base;
    const withoutQuote = base.filter((status) => status !== 'PENDIENTE_COTIZACION');
    return from === 'PENDIENTE' ? ['PROGRAMADA', ...withoutQuote] : withoutQuote;
}

export function isManualWasteRequestStatusTarget(
    from: WasteRequestStatus,
    to: WasteRequestStatus,
    options: WasteRequestStatusOptions = {},
): boolean {
    return wasteRequestStatusTransitions(from, options).includes(to) && !WASTE_REQUEST_SYSTEM_ONLY_STATUSES.includes(to);
}

export function canReopenWasteRequest(services: { status: string }[]): boolean {
    return services.every((service) => service.status === 'CANCELADO');
}

export function canChangeWasteRequestStatus(
    status: WasteRequestStatus,
    options: WasteRequestStatusOptions = {},
): boolean {
    return wasteRequestStatusTransitions(status, options).length > 0;
}

export function statusAfterReview(options: WasteRequestStatusOptions = {}): WasteRequestStatus {
    return options.quotesEnabled === false ? 'PROGRAMADA' : 'PENDIENTE_COTIZACION';
}

export type WasteRequestStatusBadgeVariant = 'secondary' | 'default' | 'outline' | 'destructive';

export const WASTE_REQUEST_STATUS_LABEL: Record<WasteRequestStatus, string> = {
    PENDIENTE: 'Pendiente',
    BLOQUEADA: 'Bloqueada',
    PENDIENTE_COTIZACION: 'Pendiente de cotizar',
    COTIZADA: 'Cotizada',
    PROGRAMADA: 'Programada',
    EN_EJECUCION: 'En ejecución',
    PENDIENTE_CREACION_SIESA: 'Pendiente de creación en Siesa',
    RECHAZADA_CLIENTE: 'Rechazada por el cliente',
    CERRADA: 'Cerrada',
    RECHAZADA: 'Rechazada',
};

export const WASTE_REQUEST_STATUS_VARIANT: Record<WasteRequestStatus, WasteRequestStatusBadgeVariant> = {
    PENDIENTE: 'secondary',
    BLOQUEADA: 'destructive',
    PENDIENTE_COTIZACION: 'secondary',
    COTIZADA: 'default',
    PROGRAMADA: 'default',
    EN_EJECUCION: 'default',
    PENDIENTE_CREACION_SIESA: 'secondary',
    RECHAZADA_CLIENTE: 'destructive',
    CERRADA: 'outline',
    RECHAZADA: 'destructive',
};

export type WasteRequestDisplayStatus = WasteRequestStatus | 'PENDIENTE_PROGRAMACION';

export const WASTE_REQUEST_DISPLAY_STATUSES: WasteRequestDisplayStatus[] = [
    'PENDIENTE',
    'BLOQUEADA',
    'PENDIENTE_COTIZACION',
    'COTIZADA',
    'RECHAZADA_CLIENTE',
    'PENDIENTE_CREACION_SIESA',
    'PENDIENTE_PROGRAMACION',
    'PROGRAMADA',
    'EN_EJECUCION',
    'CERRADA',
    'RECHAZADA',
];

export function resolveWasteRequestDisplayStatus(wasteRequest: {
    status: WasteRequestStatus;
    pendienteDeProgramacion?: boolean | null;
    clientSiesaVerified?: boolean | null;
    carteraCheckFailed?: boolean | null;
}): WasteRequestDisplayStatus {
    if (isWasteRequestInProgress(wasteRequest.status) && wasteRequest.pendienteDeProgramacion) {
        return 'PENDIENTE_PROGRAMACION';
    }
    return wasteRequest.status;
}

export const WASTE_REQUEST_DISPLAY_STATUS_LABEL: Record<WasteRequestDisplayStatus, string> = {
    ...WASTE_REQUEST_STATUS_LABEL,
    PROGRAMADA: 'Programada',
    PENDIENTE_PROGRAMACION: 'Pendiente de programación',
};

export type WasteRequestStatusTone =
    | 'red'
    | 'rose'
    | 'yellow'
    | 'amber'
    | 'orange'
    | 'sky'
    | 'teal'
    | 'emerald'
    | 'zinc';

export const WASTE_REQUEST_STATUS_TONE: Record<WasteRequestDisplayStatus, WasteRequestStatusTone> = {
    BLOQUEADA: 'red',
    RECHAZADA: 'rose',
    PENDIENTE: 'yellow',
    PENDIENTE_CREACION_SIESA: 'amber',
    RECHAZADA_CLIENTE: 'yellow',
    PENDIENTE_COTIZACION: 'amber',
    COTIZADA: 'sky',
    PENDIENTE_PROGRAMACION: 'orange',
    PROGRAMADA: 'emerald',
    EN_EJECUCION: 'teal',
    CERRADA: 'zinc',
};

export const updateWasteRequestStatusSchema = z
    .object({
        status: wasteRequestStatusSchema,
        reason: z.string().trim().min(1).max(500).optional(),
    })
    .refine((data) => data.status !== 'RECHAZADA' || !!data.reason?.trim(), {
        message: 'Debe indicar un motivo de rechazo.',
        path: ['reason'],
    });
export type UpdateWasteRequestStatus = z.infer<typeof updateWasteRequestStatusSchema>;

export const clientCreditStudyStatusSchema = z.enum(['APROBADO', 'RECHAZADO']);
export type ClientCreditStudyStatus = z.infer<typeof clientCreditStudyStatusSchema>;

export const CLIENT_CREDIT_STUDY_STATUS_LABEL: Record<ClientCreditStudyStatus, string> = {
    APROBADO: 'Aprobado',
    RECHAZADO: 'Rechazado',
};

export const creditStudyDecisionSchema = z
    .object({
        status: clientCreditStudyStatusSchema,
        creditLimit: z.number().positive().optional(),
        reason: z.string().trim().min(1).max(500).optional(),
    })
    .refine((data) => data.status !== 'APROBADO' || data.creditLimit != null, {
        message: 'Indica el cupo de crédito aprobado.',
        path: ['creditLimit'],
    })
    .refine((data) => data.status !== 'RECHAZADO' || !!data.reason?.trim(), {
        message: 'Indica el motivo del rechazo, se le informa al cliente.',
        path: ['reason'],
    });
export type CreditStudyDecision = z.infer<typeof creditStudyDecisionSchema>;

export const quoteItemTariffSchema = z.object({
    itemId: z.string().min(1),
    tariffValue: z.number().positive(),
});
export type QuoteItemTariff = z.infer<typeof quoteItemTariffSchema>;

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (AAAA-MM-DD).');

export const contractVehicleSchema = z.object({
    plate: z.string().trim().min(1).max(20),
    vehicleType: z.string().trim().max(60).optional(),
    driver: z.string().trim().min(1).max(120),
    driverDocument: z.string().trim().max(30).optional(),
    arl: z.string().trim().max(60).optional(),
});

export const quoteContractSchema = z
    .object({
        legalRepresentative: z.string().trim().min(1, 'Indica el representante legal.').max(150),
        legalRepresentativeDocument: z
            .string()
            .trim()
            .min(1, 'Indica la cédula del representante legal.')
            .max(30),
        legalRepresentativeDocumentPlace: z
            .string()
            .trim()
            .min(1, 'Indica el lugar de expedición de la cédula.')
            .max(80),
        durationMonths: z.number().int().min(1).max(120),
        startDate: dateOnlySchema,
        endDate: dateOnlySchema,
        vehicles: z.array(contractVehicleSchema).max(50).optional(),
    })
    .refine((data) => data.endDate >= data.startDate, {
        message: 'La fecha de terminación no puede ser anterior a la de inicio.',
        path: ['endDate'],
    });
export type QuoteContract = z.infer<typeof quoteContractSchema>;

export const DEFAULT_QUOTE_VAT_RATE = 19;

export const quoteVatValue = (quotedValue: number, vatRate: number): number =>
    Math.round(quotedValue * vatRate) / 100;

export const formatVatRate = (vatRate: number): string =>
    new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(vatRate);

export const quoteTotalWithVat = (wasteRequest: {
    quotedValue: number | null;
    quoteVatValue: number | null;
}): number | null =>
    wasteRequest.quotedValue === null
        ? null
        : Math.round((wasteRequest.quotedValue + (wasteRequest.quoteVatValue ?? 0)) * 100) / 100;

export const generateQuoteSchema = z.object({
    value: z.number().positive(),
    vatRate: z
        .number()
        .positive('El IVA debe ser mayor a 0.')
        .max(100, 'El IVA no puede superar el 100%.')
        .optional(),
    observations: z.string().trim().max(1000).optional(),
    creditStudy: creditStudyDecisionSchema.optional(),
    items: z.array(quoteItemTariffSchema).optional(),
    vehicleTariffValue: z.number().positive().optional(),
    contract: quoteContractSchema,
});
export type GenerateQuote = z.infer<typeof generateQuoteSchema>;

export const WASTE_REQUEST_MAX_VEHICLES = 20;

export const scheduleVehicleSchema = z.object({
    vehicleId: z.string().min(1),
    driverId: z.string().min(1).optional(),
    driverName: z.string().trim().min(1),
    pickupDate: z.string().min(1),
    pickupTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:mm).'),
});
export type ScheduleVehicle = z.infer<typeof scheduleVehicleSchema>;

export const scheduleWasteRequestSchema = z
    .object({
        vehicles: z
            .array(scheduleVehicleSchema)
            .min(1, 'Agrega un vehículo.')
            .max(WASTE_REQUEST_MAX_VEHICLES, `Máximo ${WASTE_REQUEST_MAX_VEHICLES} vehículos por solicitud.`),
        notificationEmail: z.email().optional(),
    })
    .superRefine((data, ctx) => {
        const seen = new Set<string>();
        data.vehicles.forEach((vehicle, index) => {
            if (!vehicle.vehicleId || !vehicle.pickupTime) return;
            const key = `${vehicle.vehicleId}|${vehicle.pickupDate}|${vehicle.pickupTime}`;
            if (seen.has(key)) {
                ctx.addIssue({
                    code: 'custom',
                    message: 'Este vehículo ya está en otra fila a la misma fecha y hora.',
                    path: ['vehicles', index, 'pickupTime'],
                });
            }
            seen.add(key);
        });
    });
export type ScheduleWasteRequest = z.infer<typeof scheduleWasteRequestSchema>;

export const addWasteRequestVehicleSchema = scheduleVehicleSchema.extend({
    notificationEmail: z.email().optional(),
});
export type AddWasteRequestVehicle = z.infer<typeof addWasteRequestVehicleSchema>;

export const updateWasteRequestVehicleSchema = scheduleVehicleSchema;
export type UpdateWasteRequestVehicle = z.infer<typeof updateWasteRequestVehicleSchema>;

export const cancelWasteRequestVehicleSchema = z.object({
    reason: z.string().trim().min(1, 'Indica el motivo.').max(500),
});
export type CancelWasteRequestVehicle = z.infer<typeof cancelWasteRequestVehicleSchema>;

export const carteraDecisionSchema = z.object({
    decision: z.enum(['APROBAR', 'RECHAZAR']),
    reason: z.string().trim().min(1).max(500),
});
export type CarteraDecision = z.infer<typeof carteraDecisionSchema>;

export const assignWasteRequestMemberSchema = z.object({
    assignedMemberId: z.string().min(1).nullish(),
});
export type AssignWasteRequestMember = z.infer<
    typeof assignWasteRequestMemberSchema
>;

export const setWasteRequestAxleConfigurationSchema = z.object({
    axleConfigurationId: z.string().min(1, 'Selecciona la configuración de ejes.'),
});
export type SetWasteRequestAxleConfiguration = z.infer<
    typeof setWasteRequestAxleConfigurationSchema
>;

export const setWasteRequestTripsSchema = z.object({
    trips: z.number().int().positive('La cantidad de viajes debe ser mayor que 0.'),
});
export type SetWasteRequestTrips = z.infer<typeof setWasteRequestTripsSchema>;

export const RUT_REQUIRED_MESSAGE =
    'El RUT es obligatorio cuando el tipo de documento es NIT.';

export const isRutRequired = (
    documentTypeCode: string | null | undefined,
): boolean => documentTypeCode === NIT_DOCUMENT_TYPE_CODE;

export const wasteRequestItemSchema = z.object({
    wasteTypeId: z.string().min(1),
    approximateQuantity: z.number().positive(),
    measurementUnitId: z.string().min(1),
    tarifaResiduoId: z.string().nullable().optional(),
    treatmentId: z.string().nullable().optional(),
    disposalSiteId: z.string().nullable().optional(),
});
export type WasteRequestItemInput = z.infer<typeof wasteRequestItemSchema>;

const wasteRequestFieldsSchema = z.object({
    requesterDocumentTypeId: z.string().min(1),
    requesterDocumentNumber: z.string().min(1),
    requesterRut: z.string().max(20).nullable().optional(),
    requesterName: z.string().min(1),
    requesterEmail: z.email(),
    requesterPhone: z.string().min(1),
    legalRepresentative: z.string().trim().min(1, 'Indica el representante legal.').max(150),
    legalRepresentativeDocument: z
        .string()
        .trim()
        .min(1, 'Indica la cédula del representante legal.')
        .max(30),
    legalRepresentativeDocumentPlace: z
        .string()
        .trim()
        .min(1, 'Indica el lugar de expedición de la cédula.')
        .max(80),
    isPublicUtility: z.boolean().default(false),
    nuapCode: z.string().min(1).nullable().optional(),
    items: z.array(wasteRequestItemSchema).min(1, 'Debe agregar al menos un residuo.'),
    requiresTransport: z.boolean().default(false),
    vehicleTypeId: z.string().nullable().optional(),
    axleConfigurationId: z.string().nullable().optional(),
    manualTrips: z.number().int().positive().nullable().optional(),
    tarifaVehiculoId: z.string().nullable().optional(),
    pickupAddress: z.string().min(1).nullable().optional(),
    pickupDepartment: z.string().min(1).nullable().optional(),
    pickupCity: z.string().min(1).nullable().optional(),
    pickupLat: z.number().nullable().optional(),
    pickupLng: z.number().nullable().optional(),
    pickupFrequencyId: z.string().nullable().optional(),
    pickupStartDate: z.string().nullable().optional(),
    pickupWeekdays: z.array(z.string()).default([]),
    dropoffAddress: z.string().min(1).nullable().optional(),
    dropoffDepartment: z.string().min(1).nullable().optional(),
    dropoffCity: z.string().min(1).nullable().optional(),
    dropoffLat: z.number().nullable().optional(),
    dropoffLng: z.number().nullable().optional(),
    observations: z.string().max(1000).nullable().optional(),
    dataProcessingAccepted: z
        .boolean()
        .refine((value) => value === true, {
            message: 'Debe aceptar el Tratamiento de Datos Personales.',
        }),
    paymentTerms: wasteRequestPaymentTermsSchema.default('CONTADO'),
    creditStudyAuthorized: z.boolean().default(false),
    contractType: wasteRequestContractTypeSchema.nullable().optional(),
    generatorIds: generatorIdsSchema.default([]),
    delivery: wasteRequestDeliverySchema.nullish(),
});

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
            if (!data.vehicleTypeId) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['vehicleTypeId'],
                    message: 'El tipo de vehículo es obligatorio cuando se requiere transporte.',
                });
            }
            if (!data.pickupAddress) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['pickupAddress'],
                    message: 'La dirección de recolección es obligatoria cuando se requiere transporte.',
                });
            }
            if (!data.pickupDepartment) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['pickupDepartment'],
                    message: 'El departamento de recolección es obligatorio cuando se requiere transporte.',
                });
            }
            if (!data.pickupCity) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['pickupCity'],
                    message: 'La ciudad de recolección es obligatoria cuando se requiere transporte.',
                });
            } else if (
                data.pickupDepartment &&
                !getCitiesByDepartment(data.pickupDepartment).includes(data.pickupCity)
            ) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['pickupCity'],
                    message: 'La ciudad de recolección no pertenece al departamento seleccionado.',
                });
            }
            if (!data.pickupStartDate) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['pickupStartDate'],
                    message: 'La fecha de inicio de recolección es obligatoria cuando se requiere transporte.',
                });
            }
        }
        if (
            data.dropoffDepartment &&
            data.dropoffCity &&
            !getCitiesByDepartment(data.dropoffDepartment).includes(data.dropoffCity)
        ) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['dropoffCity'],
                message: 'La ciudad de entrega no pertenece al departamento seleccionado.',
            });
        }
        if (!data.requiresTransport && !data.delivery) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['delivery'],
                message: 'Selecciona los vehículos de tu flota que llevarán los residuos a planta.',
            });
        }
        if (!data.creditStudyAuthorized) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['creditStudyAuthorized'],
                message: 'Debe autorizar el estudio de crédito.',
            });
        }
    });
}

export const createWasteRequestSchema = applyWasteRequestRules(wasteRequestFieldsSchema);
export type CreateWasteRequest = z.infer<typeof createWasteRequestSchema>;

export const createInternalWasteRequestSchema = applyWasteRequestRules(
    wasteRequestFieldsSchema.extend({ clientId: z.string().min(1) }),
);
export type CreateInternalWasteRequest = z.infer<typeof createInternalWasteRequestSchema>;

/**
 * Edición general de una solicitud existente. Acepta el mismo shape que la
 * creación (los datos del cliente — clientId, cartera, status — se preservan
 * en el backend, no vienen en el DTO). El frontend precarga el formulario
 * desde `GET /:id` y envía el shape completo.
 */
export const updateWasteRequestSchema = applyWasteRequestRules(
    wasteRequestFieldsSchema.extend({ expectedUpdatedAt: z.string().datetime({ offset: true }).optional() }),
);
export const WASTE_REQUEST_STALE_EDIT_MESSAGE =
    'Otra persona modificó esta solicitud mientras la editabas. Recarga la página para ver los cambios antes de guardar.';
export type UpdateWasteRequest = z.infer<typeof updateWasteRequestSchema>;

export const wasteRequestPrecheckSchema = z.object({
    clientId: z.string().min(1),
});
export type WasteRequestPrecheck = z.infer<typeof wasteRequestPrecheckSchema>;

export const createWasteRequestDraftSchema = z.object({
    clientId: z.string().min(1),
});
export type CreateWasteRequestDraft = z.infer<typeof createWasteRequestDraftSchema>;

export const WASTE_REQUEST_DEFAULT_CLOSE_TOLERANCE_PERCENT = 5;
export const WASTE_REQUEST_MAX_CLOSE_TOLERANCE_PERCENT = 50;

export const closeWasteRequestSchema = z.object({
    reason: z
        .string()
        .trim()
        .min(5, 'Indica el motivo del cierre (mínimo 5 caracteres).')
        .max(500),
});
export type CloseWasteRequest = z.infer<typeof closeWasteRequestSchema>;

export const updateWasteRequestNotificationSettingsSchema = z.object({
    commercialEmails: z.array(z.string().email()).max(10),
    accountingEmails: z.array(z.string().email()).max(10),
    closeTolerancePercent: z
        .number({ error: 'Ingresa el porcentaje de tolerancia.' })
        .min(0, 'La tolerancia no puede ser negativa.')
        .max(WASTE_REQUEST_MAX_CLOSE_TOLERANCE_PERCENT, `La tolerancia no puede superar ${WASTE_REQUEST_MAX_CLOSE_TOLERANCE_PERCENT} %.`)
        .optional(),
});
export type UpdateWasteRequestNotificationSettings = z.infer<
    typeof updateWasteRequestNotificationSettingsSchema
>;

export const clientRespondWasteRequestSchema = z
    .object({
        decision: z.enum(['ACEPTADA_CLIENTE', 'RECHAZADA_CLIENTE']),
        reason: z.string().trim().max(500).optional(),
        delivery: clientDeliveryWindowPlanSchema.optional(),
    })
    .refine((data) => data.decision !== 'RECHAZADA_CLIENTE' || !!data.reason?.trim(), {
        message: 'Debe indicar un motivo de rechazo.',
        path: ['reason'],
    });
export type ClientRespondWasteRequest = z.infer<typeof clientRespondWasteRequestSchema>;

