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

export const DRIVER_COLLECTION_UNIT_REQUIRED_MESSAGE = 'Selecciona la unidad de medida de cada residuo.';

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

export const driverCollectionInputSchema = z.object({
    manifestNumber: z.string().trim().min(1, 'El número de manifiesto es obligatorio.').max(100),
    discharges: z
        .array(driverCollectionDischargeSchema)
        .min(1, 'Registra al menos un tipo de residuo.')
        .max(
            DRIVER_COLLECTION_MAX_DISCHARGES,
            `Puedes registrar como máximo ${DRIVER_COLLECTION_MAX_DISCHARGES} tipos de residuo.`,
        ),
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

export const departureChecklistSchema = z.object({
    documents: z.literal(true, 'Confirma que los documentos están al día.'),
    maintenance: z.literal(true, 'Confirma que el mantenimiento está verificado.'),
    fuel: z.literal(true, 'Confirma que el combustible está completo.'),
    safetyKit: z.literal(true, 'Confirma que el kit de seguridad está revisado.'),
});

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

export const VEHICLE_DEPARTURE_REQUIRED_MESSAGE =
    'Confirma la salida del vehículo en la pestaña Vehículo antes de iniciar ruta.';
export const VEHICLE_DEPARTURE_ALREADY_REGISTERED_MESSAGE = 'La salida de este vehículo ya fue registrada hoy.';
export const DEPARTURE_CHECKLIST_REQUIRED_MESSAGE =
    'Completa todos los puntos de la revisión antes de iniciar la ruta.';
export type StartRoute = z.infer<typeof startRouteSchema>;

export const driverConfirmUnloadSchema = z.object({
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    occurredAt: driverOccurredAtSchema,
});
export type DriverConfirmUnload = z.infer<typeof driverConfirmUnloadSchema>;
