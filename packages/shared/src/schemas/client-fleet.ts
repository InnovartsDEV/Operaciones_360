import { z } from 'zod';
import { driverDocumentTypes, isValidDriverDocumentNumber, type DriverDocumentType } from './driver';
import { WEEKDAY_CODES } from './fixed-route';
import { deliveryWindowRangeFieldsSchema, refineDeliveryWindowRange } from './delivery-window';

export const clientFleetPlateTakenMessage = (organizationName: string) =>
    `Esta placa ya está registrada. Comunícate con ${organizationName}.`;
export const CLIENT_DELIVERY_NO_CONTRACT_MESSAGE =
    'No tienes una solicitud sin recogida aceptada con contrato vigente para esa fecha.';
export const CLIENT_DELIVERY_PENDING_LABEL = 'Entrega pendiente';

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (AAAA-MM-DD).');
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:mm).');

const clientVehicleFieldsSchema = z.object({
    plate: z.string().trim().min(1, 'La placa es obligatoria.').max(20),
    vehicleTypeId: z.string().nullish(),
    codigoRunt: z.string().trim().max(40).nullish(),
});

export const createClientVehicleSchema = clientVehicleFieldsSchema;
export type CreateClientVehicle = z.infer<typeof createClientVehicleSchema>;

export const updateClientVehicleSchema = clientVehicleFieldsSchema.partial();
export type UpdateClientVehicle = z.infer<typeof updateClientVehicleSchema>;

const staffClientVehicleFieldsSchema = clientVehicleFieldsSchema.extend({
    name: z.string().trim().max(120).nullish(),
    axleConfigurationId: z.uuid('Selecciona una configuración de ejes válida.').nullish(),
    requiresExitWeighing: z.boolean().optional(),
    tareWeight: z
        .number()
        .positive('La tara debe ser mayor que 0.')
        .multipleOf(0.01, 'La tara admite máximo 2 decimales.')
        .nullish(),
});

export const createStaffClientVehicleSchema = staffClientVehicleFieldsSchema;
export type CreateStaffClientVehicle = z.infer<typeof createStaffClientVehicleSchema>;

export const updateStaffClientVehicleSchema = staffClientVehicleFieldsSchema.partial();
export type UpdateStaffClientVehicle = z.infer<typeof updateStaffClientVehicleSchema>;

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
            message: 'Número de identificación inválido para el tipo seleccionado',
        });
    }
}

const clientDriverFieldsSchema = z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio.').max(150),
    phone: z.string().trim().max(30).nullish(),
    typeDocument: z.enum(driverDocumentTypes, { message: 'Selecciona un tipo de documento' }),
    numberDocument: z.string().trim().min(1, 'El número de identificación es obligatorio.'),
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

export const CLIENT_DELIVERY_MAX_VEHICLES = 20;

export function refineDistinctDeliverySlots(
    vehicles: readonly { vehicleId: string; date?: string | null; time: string }[],
    ctx: z.RefinementCtx,
    path: string,
): void {
    const seen = new Set<string>();
    vehicles.forEach((vehicle, index) => {
        if (!vehicle.vehicleId || !vehicle.time) return;
        const key = `${vehicle.vehicleId}|${vehicle.date ?? ''}|${vehicle.time}`;
        if (seen.has(key)) {
            ctx.addIssue({
                code: 'custom',
                message: 'Este vehículo ya está en otra fila a la misma fecha y hora.',
                path: [path, index, 'time'],
            });
        }
        seen.add(key);
    });
}

const deliveryVehicleWasteSchema = z.object({
    wasteTypeId: z.string().min(1),
    quantity: z.number().positive('La cantidad debe ser mayor que 0.').nullish(),
    measurementUnitId: z.string().min(1).nullish(),
});
export type DeliveryVehicleWaste = z.infer<typeof deliveryVehicleWasteSchema>;

export const clientDeliveryVehicleSchema = clientDeliveryConfirmationSchema.extend({
    wastes: z
        .array(deliveryVehicleWasteSchema)
        .min(1, 'Agrega al menos un residuo.')
        .max(50)
        .refine((wastes) => new Set(wastes.map((w) => w.wasteTypeId)).size === wastes.length, {
            message: 'Hay residuos repetidos.',
        }),
});
export type ClientDeliveryVehicle = z.infer<typeof clientDeliveryVehicleSchema>;

export const clientDeliveryVehiclesSchema = z
    .array(clientDeliveryVehicleSchema)
    .min(1, 'Agrega un vehículo.')
    .max(CLIENT_DELIVERY_MAX_VEHICLES, `Máximo ${CLIENT_DELIVERY_MAX_VEHICLES} vehículos por entrega.`);

export const clientDeliveryPlanSchema = z
    .object({ vehicles: clientDeliveryVehiclesSchema })
    .superRefine((data, ctx) => refineDistinctDeliverySlots(data.vehicles, ctx, 'vehicles'));
export type ClientDeliveryPlan = z.infer<typeof clientDeliveryPlanSchema>;

export const clientDeliveryWindowVehicleSchema = deliveryWindowRangeFieldsSchema
    .extend({
        wastes: z
            .array(deliveryVehicleWasteSchema)
            .min(1, 'Agrega al menos un residuo.')
            .max(50)
            .refine((wastes) => new Set(wastes.map((w) => w.wasteTypeId)).size === wastes.length, {
                message: 'Hay residuos repetidos.',
            }),
    })
    .superRefine((data, ctx) => refineDeliveryWindowRange(data, ctx));
export type ClientDeliveryWindowVehicle = z.infer<typeof clientDeliveryWindowVehicleSchema>;

export const clientDeliveryWindowVehiclesSchema = z
    .array(clientDeliveryWindowVehicleSchema)
    .min(1, 'Agrega un vehículo.')
    .max(CLIENT_DELIVERY_MAX_VEHICLES, `Máximo ${CLIENT_DELIVERY_MAX_VEHICLES} vehículos por entrega.`)
    .refine((vehicles) => new Set(vehicles.map((v) => v.vehicleId)).size === vehicles.length, {
        message: 'Hay vehículos repetidos.',
    });

export const clientDeliveryWindowPlanSchema = z.object({ vehicles: clientDeliveryWindowVehiclesSchema });
export type ClientDeliveryWindowPlan = z.infer<typeof clientDeliveryWindowPlanSchema>;

export const rescheduleClientDeliverySchema = clientDeliveryConfirmationSchema.extend({
    scheduledServiceId: z.string().min(1),
});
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

export const createClientDeliveryVehicleSchema = clientDeliveryConfirmationSchema.extend({
    wastes: deliveryWastesSchema,
});
export type CreateClientDeliveryVehicle = z.infer<typeof createClientDeliveryVehicleSchema>;

export const createClientDeliverySchema = z
    .object({
        referenceWasteRequestId: z.string().min(1, 'Selecciona la solicitud asociada.'),
        vehicles: z
            .array(createClientDeliveryVehicleSchema)
            .min(1, 'Agrega un vehículo.')
            .max(CLIENT_DELIVERY_MAX_VEHICLES, `Máximo ${CLIENT_DELIVERY_MAX_VEHICLES} vehículos por entrega.`),
    })
    .superRefine((data, ctx) => refineDistinctDeliverySlots(data.vehicles, ctx, 'vehicles'));
export type CreateClientDelivery = z.infer<typeof createClientDeliverySchema>;

export const createClientRecurringDeliverySchema = z
    .object({
        referenceWasteRequestId: z.string().min(1, 'Selecciona la solicitud asociada.'),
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

export const FLEET_OWNER_FILTERS = ['own', 'clients', 'all'] as const;
export type FleetOwnerFilter = (typeof FLEET_OWNER_FILTERS)[number];

export const fleetOwnerQuerySchema = z.object({
    owner: z.preprocess((value) => (value === 'bioger' ? 'own' : value), z.enum(FLEET_OWNER_FILTERS)).default('own'),
});
export type FleetOwnerQuery = z.infer<typeof fleetOwnerQuerySchema>;
