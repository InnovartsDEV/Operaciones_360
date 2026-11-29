import { z } from 'zod';
import { ORGANIZATION_MODULES } from '../lib/organization-modules';

export const updateOrganizationModulesSchema = z.object({
    modules: z.array(z.enum(ORGANIZATION_MODULES)).max(ORGANIZATION_MODULES.length),
});
export type UpdateOrganizationModules = z.infer<typeof updateOrganizationModulesSchema>;

export type OrganizationModules = {
    modules: (typeof ORGANIZATION_MODULES)[number][];
};
