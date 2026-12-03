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

export const RESOURCE_KINDS = ['VEHICLE', 'MACHINERY'] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];
export const RESOURCE_KIND_LABELS: Record<ResourceKind, string> = {
    VEHICLE: 'Vehículo',
    MACHINERY: 'Maquinaria',
};

export const VEHICLE_PLATE_REQUIRED_MESSAGE = 'La placa es obligatoria.';
export const MACHINERY_CODE_REQUIRED_MESSAGE = 'El código interno es obligatorio para la maquinaria.';
export const MACHINERY_CODE_FORMAT_MESSAGE = 'El código interno solo admite letras, números y guiones intermedios.';
export const VEHICLE_CODE_NOT_ALLOWED_MESSAGE = 'El código interno es solo para maquinaria. Los vehículos se identifican por la placa.';

const INTERNAL_CODE_PATTERN = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

export function normalizeInternalCode(code: string | null | undefined): string | null {
    return code?.replace(/\s+/g, '').toUpperCase() || null;
}

export function vehicleIdentityError(identity: {
    kind: ResourceKind;
    plate: string | null;
    internalCode: string | null;
}): string | null {
    if (identity.kind === 'VEHICLE') {
        if (!identity.plate) return VEHICLE_PLATE_REQUIRED_MESSAGE;
        return identity.internalCode ? VEHICLE_CODE_NOT_ALLOWED_MESSAGE : null;
    }
    if (!identity.internalCode) return MACHINERY_CODE_REQUIRED_MESSAGE;
    return INTERNAL_CODE_PATTERN.test(identity.internalCode) ? null : MACHINERY_CODE_FORMAT_MESSAGE;
}

const capacitySchema = z
    .number()
    .positive('La capacidad debe ser mayor que 0.')
    .multipleOf(0.01, 'La capacidad admite máximo 2 decimales.')
    .nullish();

const vehicleBaseSchema = z.object({
    kind: z.enum(RESOURCE_KINDS).optional(),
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

export function vehicleCapacityKg(
    vehicle: { capacityKg?: number | null; axleConfiguration?: { pesoMaximoKg: number | null } | null },
    weighingEnabled: boolean,
): number | null {
    const capacityKg = vehicle.capacityKg ?? null;
    const axleKg = vehicle.axleConfiguration?.pesoMaximoKg ?? null;
    return weighingEnabled ? (axleKg ?? capacityKg) : (capacityKg ?? axleKg);
}

export function vehicleNeedsTare(vehicle: { tareWeight?: number | null }): boolean {
    return vehicle.tareWeight == null || vehicle.tareWeight <= 0;
}

export const createVehicleSchema = vehicleBaseSchema.superRefine((value, ctx) => {
    const kind = value.kind ?? 'VEHICLE';
    const message = vehicleIdentityError({
        kind,
        plate: value.plate?.trim() || null,
        internalCode: normalizeInternalCode(value.internalCode),
    });
    if (message) {
        ctx.addIssue({ code: 'custom', path: [kind === 'VEHICLE' ? 'plate' : 'internalCode'], message });
    }
});
export type CreateVehicle = z.infer<typeof createVehicleSchema>;

export const updateVehicleSchema = vehicleBaseSchema
    .extend({ requiresExitWeighing: z.boolean().optional() })
    .partial();
export type UpdateVehicle = z.infer<typeof updateVehicleSchema>;

export const setVehicleActiveSchema = z.object({ isActive: z.boolean() });
export type SetVehicleActive = z.infer<typeof setVehicleActiveSchema>;
