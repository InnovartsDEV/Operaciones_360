import { z } from 'zod';
import { patchSchemaOf } from '../lib/patch-schema';

export const createDisposalSiteSchema = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    address: z.string().nullish(),
    schedule: z.string().nullish(),
    capacity: z.coerce.number().int().nonnegative().nullish(),
    lat: z.number().nullish(),
    lng: z.number().nullish(),
    active: z.boolean().default(true),
    requiresUnloadConfirmation: z.boolean().default(true),
});
export type CreateDisposalSite = z.infer<typeof createDisposalSiteSchema>;

export const updateDisposalSiteSchema = patchSchemaOf(createDisposalSiteSchema);
export type UpdateDisposalSite = z.infer<typeof updateDisposalSiteSchema>;

export const setDisposalSiteActiveSchema = z.object({ active: z.boolean() });
export type SetDisposalSiteActive = z.infer<typeof setDisposalSiteActiveSchema>;
