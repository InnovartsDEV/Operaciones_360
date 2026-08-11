import { z } from 'zod';

const optionalCssColor = z.string().max(64).optional();

export const updateOrganizationBrandingSchema = z.object({
    logoUrl: z.string().max(500_000).nullable().optional(),
    primaryColor: optionalCssColor,
    secondaryColor: optionalCssColor,
});
export type UpdateOrganizationBranding = z.infer<typeof updateOrganizationBrandingSchema>;