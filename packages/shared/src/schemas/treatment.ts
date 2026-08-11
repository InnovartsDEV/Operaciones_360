import { z } from 'zod';

export const createTreatmentSchema = z.object({
    code: z.string().min(1).max(64),
    name: z.string().min(1).max(150),
    description: z.string().max(500).nullable().optional(),
    active: z.boolean().default(true),
});
export type CreateTreatment = z.infer<typeof createTreatmentSchema>;

export const updateTreatmentSchema = createTreatmentSchema.partial();
export type UpdateTreatment = z.infer<typeof updateTreatmentSchema>;

export const setTreatmentActiveSchema = z.object({ active: z.boolean() });
export type SetTreatmentActive = z.infer<typeof setTreatmentActiveSchema>;

export const assignTreatmentWasteTypeSchema = z.object({
    wasteTypeId: z.string().min(1),
});
export type AssignTreatmentWasteType = z.infer<typeof assignTreatmentWasteTypeSchema>;