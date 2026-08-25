import { z } from 'zod';

export const createVehicleAssignmentSchema = z.object({
    driverId: z.string().min(1),
    vehicleId: z.string().min(1),
});
export type CreateVehicleAssignment = z.infer<typeof createVehicleAssignmentSchema>;

export const updateVehicleAssignmentSchema = createVehicleAssignmentSchema.partial();
export type UpdateVehicleAssignment = z.infer<typeof updateVehicleAssignmentSchema>;

export const setVehicleAssignmentActiveSchema = z.object({ isActive: z.boolean() });
export type SetVehicleAssignmentActive = z.infer<typeof setVehicleAssignmentActiveSchema>;
