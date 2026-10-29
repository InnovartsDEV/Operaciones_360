import { z } from 'zod';

export const updateOrganizationWeighingSchema = z.object({
    enabled: z.boolean(),
});
export type UpdateOrganizationWeighing = z.infer<typeof updateOrganizationWeighingSchema>;
