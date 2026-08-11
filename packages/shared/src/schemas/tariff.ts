import { z } from 'zod';

export const tariffStatusSchema = z.enum(['ACTIVA', 'INACTIVA', 'VENCIDA']);
export type TariffStatusInput = z.infer<typeof tariffStatusSchema>;

export const createTariffSchema = z.object({
    name: z.string().min(1),
    value: z.number().positive(),
    annualIncreasePercent: z.number().min(0).max(100).default(0),
    status: tariffStatusSchema.default('ACTIVA'),
    expiresAt: z.string().nullable().optional(),
    vehicleTypeId: z.string().nullable().optional(),
    wasteTypeId: z.string().nullable().optional(),
    tratamientoId: z.string().nullable().optional(),
});
export type CreateTariff = z.infer<typeof createTariffSchema>;

export const updateTariffSchema = createTariffSchema.partial();
export type UpdateTariff = z.infer<typeof updateTariffSchema>;

export const setTariffStatusSchema = z.object({ status: tariffStatusSchema });
export type SetTariffStatus = z.infer<typeof setTariffStatusSchema>;

export const assignClientTariffSchema = z.object({
    tariffId: z.string().min(1),
    negotiatedValue: z.number().positive().nullable().optional(),
    validFrom: z.string().nullable().optional(),
    validUntil: z.string().nullable().optional(),
});
export type AssignClientTariff = z.infer<typeof assignClientTariffSchema>;
