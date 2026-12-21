import { z } from 'zod';

export const driverHistoryQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(500).default(50),
});
export type DriverHistoryQuery = z.infer<typeof driverHistoryQuerySchema>;

export const DRIVER_OCCURRED_AT_INVALID_MESSAGE = 'La hora registrada en el dispositivo no es válida.';

export const driverOccurredAtSchema = z.iso
    .datetime({ offset: true, error: DRIVER_OCCURRED_AT_INVALID_MESSAGE })
    .optional();

export const DRIVER_COLLECTION_UNIT_REQUIRED_MESSAGE = 'Selecciona la unidad de medida.';

export const driverCollectionDischargeSchema = z.object({
    wasteTypeId: z.string().min(1),
    quantity: z.number().positive(),
    measurementUnitId: z
        .string({ error: DRIVER_COLLECTION_UNIT_REQUIRED_MESSAGE })
        .min(1, DRIVER_COLLECTION_UNIT_REQUIRED_MESSAGE),
});

export const DRIVER_COLLECTION_MAX_DISCHARGES = 50;

export const DRIVER_COLLECTION_PHOTO_MIN_COUNT = 1;
export const DRIVER_COLLECTION_PHOTO_MAX_COUNT = 5;
export const DRIVER_COLLECTION_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const DRIVER_COLLECTION_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const DRIVER_SIGNATURE_MIME_TYPE = 'image/png';

export const driverCollectionInputSchema = z.object({
    manifestNumber: z
        .string()
        .trim()
        .max(100, 'El documento de soporte no puede superar 100 caracteres.')
        .optional(),
    discharges: z
        .array(driverCollectionDischargeSchema)
        .max(
            DRIVER_COLLECTION_MAX_DISCHARGES,
            `Puedes registrar como máximo ${DRIVER_COLLECTION_MAX_DISCHARGES} ítems.`,
        )
        .default([]),
    receivedByName: z.string().trim().max(120).optional(),
    receivedByDocument: z.string().trim().max(40).optional(),
    occurredAt: driverOccurredAtSchema,
});
export type DriverCollectionInput = z.infer<typeof driverCollectionInputSchema>;

export const DRIVER_SERVICE_STALE_STATUS_MESSAGE =
    'El servicio ya cambió de estado. Recarga la pantalla para ver su estado actual.';

export const driverAdvanceServiceSchema = z.object({
    from: z.enum(['PROGRAMADO', 'CONFIRMADO', 'EN_RUTA', 'RECOLECTANDO', 'PENDIENTE_INGRESO', 'EJECUTADO', 'CANCELADO']),
    occurredAt: driverOccurredAtSchema,
});
export type DriverAdvanceService = z.infer<typeof driverAdvanceServiceSchema>;

export const DRIVER_FIXED_ROUTE_CONFIRM_MESSAGE =
    'Los servicios de ruta fija se confirman al iniciar la ruta. Confirma la tripulación e inicia la ruta desde "Mis rutas".';

export const VEHICLE_DEPARTURE_REQUIRED_MESSAGE =
    'Confirma la salida del vehículo en la pestaña Vehículo antes de iniciar ruta.';
export const VEHICLE_DEPARTURE_ALREADY_REGISTERED_MESSAGE = 'La salida de este vehículo ya fue registrada hoy.';
export const DEPARTURE_CHECKLIST_REQUIRED_MESSAGE =
    'Completa todos los puntos de la revisión antes de iniciar la ruta.';
export const DEPARTURE_CHECKLIST_INVALID_MESSAGE =
    'La lista de salida no coincide con la configuración de la empresa.';

export const departureChecklistSchema = z
    .record(
        z
            .string()
            .trim()
            .regex(/^[a-zA-Z0-9_]{1,30}$/, 'La clave de la revisión no es válida.'),
        z.boolean().refine((value) => value, 'Confirma todos los puntos de la revisión.'),
    )
    .refine((value) => Object.keys(value).length > 0, 'Confirma todos los puntos de la revisión.');

export function departureChecklistError(
    checklist: Record<string, boolean> | undefined,
    items: readonly { key: string }[],
): string | null {
    if (!checklist) return DEPARTURE_CHECKLIST_REQUIRED_MESSAGE;
    const configured = new Set(items.map((item) => item.key));
    for (const key of Object.keys(checklist)) {
        if (!configured.has(key)) return DEPARTURE_CHECKLIST_INVALID_MESSAGE;
        if (checklist[key] !== true) return DEPARTURE_CHECKLIST_REQUIRED_MESSAGE;
    }
    for (const key of configured) {
        if (checklist[key] !== true) return DEPARTURE_CHECKLIST_REQUIRED_MESSAGE;
    }
    return null;
}

export const startRouteSchema = z.object({
    crewConfirmed: z.literal(true, 'Debes confirmar la tripulación antes de iniciar la ruta.'),
    checklist: departureChecklistSchema.optional(),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    occurredAt: driverOccurredAtSchema,
});

export const vehicleDepartureSchema = z.object({
    checklist: departureChecklistSchema,
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    occurredAt: driverOccurredAtSchema,
});
export type VehicleDepartureInput = z.infer<typeof vehicleDepartureSchema>;
export type StartRoute = z.infer<typeof startRouteSchema>;

export const driverConfirmUnloadSchema = z.object({
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    occurredAt: driverOccurredAtSchema,
});
export type DriverConfirmUnload = z.infer<typeof driverConfirmUnloadSchema>;
