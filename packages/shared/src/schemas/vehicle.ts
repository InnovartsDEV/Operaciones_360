import { z } from 'zod';

export const createVehicleSchema = z.object({
    plate: z.string().min(1),
    name: z.string().nullish(),
    vehicleTypeId: z.string().nullish(),
    requiresWeighing: z.boolean().default(true),
});
export type CreateVehicle = z.infer<typeof createVehicleSchema>;

export const updateVehicleSchema = createVehicleSchema.partial();
export type UpdateVehicle = z.infer<typeof updateVehicleSchema>;

export const setVehicleActiveSchema = z.object({ isActive: z.boolean() });
export type SetVehicleActive = z.infer<typeof setVehicleActiveSchema>;
