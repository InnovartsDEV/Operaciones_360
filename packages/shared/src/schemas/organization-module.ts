import { z } from 'zod';
import { ORGANIZATION_MODULES } from '../lib/organization-modules';

export const TMS_CORE_REQUIRED_MESSAGE = 'El módulo Transporte no se puede apagar.';

export const updateOrganizationModulesSchema = z.object({
    modules: z
        .array(z.enum(ORGANIZATION_MODULES))
        .max(ORGANIZATION_MODULES.length)
        .refine((modules) => modules.includes('TMS_CORE'), TMS_CORE_REQUIRED_MESSAGE),
});
export type UpdateOrganizationModules = z.infer<typeof updateOrganizationModulesSchema>;

export type OrganizationModules = {
    modules: (typeof ORGANIZATION_MODULES)[number][];
    siesaEnabled: boolean;
};
