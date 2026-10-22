import { z } from 'zod';

export const VEHICLE_TARE_REQUIRED_MESSAGE =
    'Configure la tara del vehículo cuando no requiere pesaje de salida.';

export const VEHICLE_TARE_MISSING_MESSAGE =
    'El vehículo no tiene una tara configurada. Configure la tara del vehículo antes de realizar el cálculo del peso neto.';

const tareWeightSchema = z
    .number()
    .positive('La tara debe ser mayor que 0.')
    .multipleOf(0.01, 'La tara admite máximo 2 decimales.')
    .nullish();

const vehicleBaseSchema = z.object({
    plate: z.string().min(1),
    name: z.string().nullish(),
    vehicleTypeId: z.string().nullish(),
    requiresExitWeighing: z.boolean().default(true),
    tareWeight: tareWeightSchema,
});

export function vehicleNeedsTare(vehicle: { requiresExitWeighing?: boolean | null; tareWeight?: number | null }): boolean {
    return vehicle.requiresExitWeighing === false && (vehicle.tareWeight == null || vehicle.tareWeight <= 0);
}

export const createVehicleSchema = vehicleBaseSchema.superRefine((value, ctx) => {
    if (vehicleNeedsTare(value)) {
        ctx.addIssue({ code: 'custom', path: ['tareWeight'], message: VEHICLE_TARE_REQUIRED_MESSAGE });
    }
});
export type CreateVehicle = z.infer<typeof createVehicleSchema>;

export const updateVehicleSchema = vehicleBaseSchema
    .extend({ requiresExitWeighing: z.boolean().optional() })
    .partial();
export type UpdateVehicle = z.infer<typeof updateVehicleSchema>;

export const setVehicleActiveSchema = z.object({ isActive: z.boolean() });
export type SetVehicleActive = z.infer<typeof setVehicleActiveSchema>;
