import { z } from 'zod';

export const createDisposalSiteSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    address: z.string().nullish(),
    schedule: z.string().nullish(),
    capacity: z.coerce.number().int().nonnegative().nullish(),
    lat: z.number().nullish(),
    lng: z.number().nullish(),
    active: z.boolean().default(true),
});
export type CreateDisposalSite = z.infer<typeof createDisposalSiteSchema>;

export const updateDisposalSiteSchema = createDisposalSiteSchema.partial();
export type UpdateDisposalSite = z.infer<typeof updateDisposalSiteSchema>;

export const setDisposalSiteActiveSchema = z.object({ active: z.boolean() });
export type SetDisposalSiteActive = z.infer<typeof setDisposalSiteActiveSchema>;

export const assignDisposalSiteWasteTypeSchema = z.object({
    wasteTypeId: z.string().min(1),
});
export type AssignDisposalSiteWasteType = z.infer<
    typeof assignDisposalSiteWasteTypeSchema
>;
