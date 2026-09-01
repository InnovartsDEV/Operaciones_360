import { z } from 'zod';

export const setRoleActiveSchema = z.object({ active: z.boolean() });
export type SetRoleActive = z.infer<typeof setRoleActiveSchema>;

export const updateBuiltInRolePermissionSchema = z.object({
    permission: z.record(z.string(), z.array(z.string())),
});
export type UpdateBuiltInRolePermission = z.infer<typeof updateBuiltInRolePermissionSchema>;
