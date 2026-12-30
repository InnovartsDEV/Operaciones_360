import { z } from 'zod';

export const ORGANIZATION_LIST_MAX_PAGE_SIZE = 500;

export const organizationListQuerySchema = z.object({
    search: z.string().trim().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(ORGANIZATION_LIST_MAX_PAGE_SIZE).optional(),
    offset: z.coerce.number().int().min(0).optional(),
});
export type OrganizationListQuery = z.infer<typeof organizationListQuerySchema>;
