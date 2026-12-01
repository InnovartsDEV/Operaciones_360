import { z } from 'zod';
import { patchSchemaOf } from '../lib/patch-schema';

export const createTreatmentSchema = z.object({
    code: z.string().min(1).max(64),
    name: z.string().min(1).max(150),
    description: z.string().max(500).nullable().optional(),
    active: z.boolean().default(true),
});
export type CreateTreatment = z.infer<typeof createTreatmentSchema>;

export const updateTreatmentSchema = patchSchemaOf(createTreatmentSchema);
export type UpdateTreatment = z.infer<typeof updateTreatmentSchema>;

export const setTreatmentActiveSchema = z.object({ active: z.boolean() });
export type SetTreatmentActive = z.infer<typeof setTreatmentActiveSchema>;

export const treatmentWasteTypeItemSchema = z.object({
    wasteTypeId: z.string().min(1, 'Selecciona el tipo de residuo.'),
    disposalSiteId: z.string().min(1, 'Selecciona la celda de disposición.'),
});
export type TreatmentWasteTypeItem = z.infer<
    typeof treatmentWasteTypeItemSchema
>;

export const setTreatmentWasteTypesSchema = z.object({
    items: z.array(treatmentWasteTypeItemSchema).superRefine((items, ctx) => {
        const seen = new Set<string>();
        items.forEach((item, index) => {
            if (seen.has(item.wasteTypeId)) {
                ctx.addIssue({
                    code: 'custom',
                    path: [index, 'wasteTypeId'],
                    message: 'El tipo de residuo está repetido.',
                });
            }
            seen.add(item.wasteTypeId);
        });
    }),
});
export type SetTreatmentWasteTypes = z.infer<
    typeof setTreatmentWasteTypesSchema
>;
