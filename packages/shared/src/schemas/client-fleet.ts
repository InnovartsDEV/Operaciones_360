import { z } from 'zod';
import { VEHICLE_TARE_REQUIRED_MESSAGE, vehicleNeedsTare } from './vehicle';
import { driverDocumentTypes, isValidDriverDocumentNumber, type DriverDocumentType } from './driver';
import { WEEKDAY_CODES } from './fixed-route';

export const CLIENT_FLEET_PLATE_TAKEN_MESSAGE = 'Esta placa ya está registrada. Comunícate con Bioger.';
export const CLIENT_DELIVERY_NO_CONTRACT_MESSAGE =
    'No tienes una solicitud sin recogida aceptada con contrato vigente para esa fecha.';
export const CLIENT_DELIVERY_PENDING_LABEL = 'Entrega pendiente';

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (AAAA-MM-DD).');
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:mm).');

const clientVehicleFieldsSchema = z.object({
    plate: z.string().trim().min(1, 'La placa es obligatoria.').max(20),
    name: z.string().trim().max(120).nullish(),
    vehicleTypeId: z.string().nullish(),
    axleConfigurationId: z.uuid('Selecciona una configuración de ejes válida.').nullish(),
    codigoRunt: z.string().trim().max(40).nullish(),
    requiresExitWeighing: z.boolean().default(true),
    tareWeight: z
        .number()
        .positive('La tara debe ser mayor que 0.')
        .multipleOf(0.01, 'La tara admite máximo 2 decimales.')
        .nullish(),
});

export const createClientVehicleSchema = clientVehicleFieldsSchema.superRefine((value, ctx) => {
    if (vehicleNeedsTare(value)) {
        ctx.addIssue({ code: 'custom', path: ['tareWeight'], message: VEHICLE_TARE_REQUIRED_MESSAGE });
    }
});
export type CreateClientVehicle = z.infer<typeof createClientVehicleSchema>;

export const updateClientVehicleSchema = clientVehicleFieldsSchema
    .extend({ requiresExitWeighing: z.boolean().optional() })
    .partial();
export type UpdateClientVehicle = z.infer<typeof updateClientVehicleSchema>;

function refineClientDriverDocument(
    data: { typeDocument?: DriverDocumentType; numberDocument?: string },
    ctx: z.RefinementCtx,
) {
    if (
        data.typeDocument &&
        data.numberDocument &&
        !isValidDriverDocumentNumber(data.typeDocument, data.numberDocument)
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['numberDocument'],
            message: 'Número de documento inválido para el tipo seleccionado',
        });
    }
}

const clientDriverFieldsSchema = z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio.').max(150),
    phone: z.string().trim().max(30).nullish(),
    typeDocument: z.enum(driverDocumentTypes, { message: 'Selecciona un tipo de documento' }),
    numberDocument: z.string().trim().min(1, 'El número de documento es obligatorio.'),
});

export const createClientDriverSchema = clientDriverFieldsSchema.superRefine(refineClientDriverDocument);
export type CreateClientDriver = z.infer<typeof createClientDriverSchema>;

export const updateClientDriverSchema = clientDriverFieldsSchema.partial().superRefine((data, ctx) => {
    if (data.typeDocument) refineClientDriverDocument(data, ctx);
});
export type UpdateClientDriver = z.infer<typeof updateClientDriverSchema>;

export const setClientFleetActiveSchema = z.object({ isActive: z.boolean() });
export type SetClientFleetActive = z.infer<typeof setClientFleetActiveSchema>;

export const wasteRequestDeliverySchema = z
    .object({
        vehicleIds: z
            .array(z.string().min(1))
            .min(1, 'Selecciona al menos un vehículo de tu flota.')
            .max(20)
            .refine((ids) => new Set(ids).size === ids.length, { message: 'Hay vehículos repetidos.' }),
        principalVehicleId: z.string().min(1, 'Marca el vehículo principal.'),
        estimatedDate: dateOnlySchema.nullish(),
    })
    .refine((data) => data.vehicleIds.includes(data.principalVehicleId), {
        message: 'El vehículo principal debe estar entre los vehículos elegidos.',
        path: ['principalVehicleId'],
    });
export type WasteRequestDeliveryInput = z.infer<typeof wasteRequestDeliverySchema>;

export const clientDeliveryConfirmationSchema = z.object({
    date: dateOnlySchema,
    time: timeSchema,
    vehicleId: z.string().min(1, 'Selecciona el vehículo.'),
    driverId: z.string().min(1, 'Selecciona el conductor.'),
});
export type ClientDeliveryConfirmation = z.infer<typeof clientDeliveryConfirmationSchema>;

export const rescheduleClientDeliverySchema = clientDeliveryConfirmationSchema;
export type RescheduleClientDelivery = z.infer<typeof rescheduleClientDeliverySchema>;

export const clientDeliveryWasteSchema = z.object({
    wasteTypeId: z.string().min(1),
    quantity: z.number().positive('La cantidad debe ser mayor que 0.'),
    measurementUnitId: z.string().min(1, 'Selecciona la unidad de medida.'),
});
export type ClientDeliveryWaste = z.infer<typeof clientDeliveryWasteSchema>;

const deliveryWastesSchema = z
    .array(clientDeliveryWasteSchema)
    .min(1, 'Agrega al menos un residuo.')
    .max(50)
    .refine((wastes) => new Set(wastes.map((w) => w.wasteTypeId)).size === wastes.length, {
        message: 'Hay residuos repetidos.',
    });

export const createClientDeliverySchema = z.object({
    referenceWasteRequestId: z.string().min(1, 'Selecciona la solicitud de referencia.'),
    date: dateOnlySchema,
    time: timeSchema,
    vehicleId: z.string().min(1, 'Selecciona el vehículo.'),
    driverId: z.string().min(1, 'Selecciona el conductor.'),
    wastes: deliveryWastesSchema,
});
export type CreateClientDelivery = z.infer<typeof createClientDeliverySchema>;

export const createClientRecurringDeliverySchema = z
    .object({
        referenceWasteRequestId: z.string().min(1, 'Selecciona la solicitud de referencia.'),
        weekdays: z.array(z.enum(WEEKDAY_CODES)).min(1, 'Selecciona al menos un día.'),
        time: timeSchema,
        startDate: dateOnlySchema,
        endDate: dateOnlySchema,
        vehicleId: z.string().min(1, 'Selecciona el vehículo.'),
        driverId: z.string().min(1, 'Selecciona el conductor.'),
        wastes: deliveryWastesSchema,
    })
    .refine((data) => data.endDate >= data.startDate, {
        message: 'La fecha de fin no puede ser anterior a la de inicio.',
        path: ['endDate'],
    });
export type CreateClientRecurringDelivery = z.infer<typeof createClientRecurringDeliverySchema>;

export const clientRecurringDeliveryActionSchema = z.object({
    action: z.enum(['PAUSAR', 'REANUDAR', 'TERMINAR']),
});
export type ClientRecurringDeliveryAction = z.infer<typeof clientRecurringDeliveryActionSchema>;

export const registerClientArrivalSchema = z.object({
    vehicleId: z.string().min(1),
    manifestNumber: z.string().trim().max(100).nullish(),
});
export type RegisterClientArrival = z.infer<typeof registerClientArrivalSchema>;

export const FLEET_OWNER_FILTERS = ['bioger', 'clients', 'all'] as const;
export type FleetOwnerFilter = (typeof FLEET_OWNER_FILTERS)[number];

export const fleetOwnerQuerySchema = z.object({
    owner: z.enum(FLEET_OWNER_FILTERS).default('bioger'),
});
export type FleetOwnerQuery = z.infer<typeof fleetOwnerQuerySchema>;
