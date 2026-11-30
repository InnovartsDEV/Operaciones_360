import { z } from 'zod';

export const VEHICLE_TARE_REQUIRED_MESSAGE = 'Configure la tara del vehículo.';

export const VEHICLE_TARE_MISSING_MESSAGE =
    'El vehículo no tiene una tara configurada. Configure la tara del vehículo antes de realizar el cálculo del peso neto.';

const tareWeightSchema = z
    .number()
    .positive('La tara debe ser mayor que 0.')
    .multipleOf(0.01, 'La tara admite máximo 2 decimales.')
    .nullish();

export const USAGE_UNITS = ['KILOMETERS', 'HOURS'] as const;
export type UsageUnit = (typeof USAGE_UNITS)[number];
export const USAGE_UNIT_LABELS: Record<UsageUnit, string> = {
    KILOMETERS: 'Kilómetros',
    HOURS: 'Horas (horómetro)',
};

export const VEHICLE_IDENTIFIER_REQUIRED_MESSAGE = 'Ingresa la placa o el código interno.';

const capacitySchema = z
    .number()
    .positive('La capacidad debe ser mayor que 0.')
    .multipleOf(0.01, 'La capacidad admite máximo 2 decimales.')
    .nullish();

const vehicleBaseSchema = z.object({
    plate: z.string().nullish(),
    internalCode: z.string().trim().max(40).nullish(),
    name: z.string().nullish(),
    vehicleTypeId: z.string().nullish(),
    codigoRunt: z.string().trim().nullish(),
    axleConfigurationId: z.uuid('Selecciona una configuración de ejes válida.').nullish(),
    usageUnit: z.enum(USAGE_UNITS).optional(),
    capacityKg: capacitySchema,
    capacityM3: capacitySchema,
    requiresExitWeighing: z.boolean().default(true),
    tareWeight: tareWeightSchema,
});

export function vehicleNeedsTare(vehicle: { tareWeight?: number | null }): boolean {
    return vehicle.tareWeight == null || vehicle.tareWeight <= 0;
}

export const createVehicleSchema = vehicleBaseSchema.superRefine((value, ctx) => {
    if (!value.plate?.trim() && !value.internalCode?.trim()) {
        ctx.addIssue({ code: 'custom', path: ['plate'], message: VEHICLE_IDENTIFIER_REQUIRED_MESSAGE });
    }
});
export type CreateVehicle = z.infer<typeof createVehicleSchema>;

export const updateVehicleSchema = vehicleBaseSchema
    .extend({ requiresExitWeighing: z.boolean().optional() })
    .partial();
export type UpdateVehicle = z.infer<typeof updateVehicleSchema>;

export const setVehicleActiveSchema = z.object({ isActive: z.boolean() });
export type SetVehicleActive = z.infer<typeof setVehicleActiveSchema>;
