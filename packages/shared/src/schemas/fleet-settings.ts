import { z } from 'zod';

export const fleetSettingsSchema = z.object({
    requiresPlate: z.boolean(),
    requiresAxleConfiguration: z.boolean(),
    requiresTareWeight: z.boolean(),
});
export type FleetSettings = z.infer<typeof fleetSettingsSchema>;

export const updateFleetSettingsSchema = fleetSettingsSchema.partial();
export type UpdateFleetSettings = z.infer<typeof updateFleetSettingsSchema>;

export const DEFAULT_FLEET_SETTINGS: FleetSettings = {
    requiresPlate: false,
    requiresAxleConfiguration: false,
    requiresTareWeight: false,
};
