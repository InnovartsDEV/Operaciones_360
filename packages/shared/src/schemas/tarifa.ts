import { z } from 'zod';
import { tariffStatusSchema } from './tariff';
import { patchSchemaOf } from '../lib/patch-schema';

const tarifaBaseSchema = z.object({
    name: z.string().trim().min(1),
    value: z.number().positive(),
    annualIncreasePercent: z.number().min(0).max(100).default(0),
    status: tariffStatusSchema.default('ACTIVA'),
    expiresAt: z.string().nullable().optional(),
});

export const createTarifaResiduoSchema = tarifaBaseSchema.extend({
    wasteTypeId: z.string().min(1),
    tratamientoId: z.string().min(1).nullish(),
    measurementUnitId: z.string().min(1),
});
export type CreateTarifaResiduo = z.infer<typeof createTarifaResiduoSchema>;

export const updateTarifaResiduoSchema = patchSchemaOf(createTarifaResiduoSchema);
export type UpdateTarifaResiduo = z.infer<typeof updateTarifaResiduoSchema>;

export const createTarifaVehiculoSchema = tarifaBaseSchema.extend({
    vehicleTypeId: z.string().min(1),
});
export type CreateTarifaVehiculo = z.infer<typeof createTarifaVehiculoSchema>;

export const updateTarifaVehiculoSchema = patchSchemaOf(createTarifaVehiculoSchema);
export type UpdateTarifaVehiculo = z.infer<typeof updateTarifaVehiculoSchema>;

export const setTarifaStatusSchema = z.object({ status: tariffStatusSchema });
export type SetTarifaStatus = z.infer<typeof setTarifaStatusSchema>;

const clienteTarifaValuesSchema = z.object({
    negotiatedValue: z.number().positive().nullable().optional(),
    validFrom: z.string().nullable().optional(),
    validUntil: z.string().nullable().optional(),
});

export const assignClienteTarifaResiduoSchema = clienteTarifaValuesSchema.extend({
    tarifaResiduoId: z.string().min(1),
});
export type AssignClienteTarifaResiduo = z.infer<typeof assignClienteTarifaResiduoSchema>;

export const assignClienteTarifaVehiculoSchema = clienteTarifaValuesSchema.extend({
    tarifaVehiculoId: z.string().min(1),
});
export type AssignClienteTarifaVehiculo = z.infer<typeof assignClienteTarifaVehiculoSchema>;

export const selectableTarifasResiduoQuerySchema = z.object({
    clientId: z.string().nullish(),
    wasteTypeId: z.string().min(1),
    tratamientoId: z.string().min(1).nullish(),
});
export type SelectableTarifasResiduoQuery = z.infer<typeof selectableTarifasResiduoQuerySchema>;

export const selectableTarifasVehiculoQuerySchema = z.object({
    clientId: z.string().nullish(),
    vehicleTypeId: z.string().min(1),
});
export type SelectableTarifasVehiculoQuery = z.infer<typeof selectableTarifasVehiculoQuerySchema>;
