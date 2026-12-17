import { z } from 'zod';

export const setRoleActiveSchema = z.object({ active: z.boolean() });
export type SetRoleActive = z.infer<typeof setRoleActiveSchema>;

export const updateBuiltInRolePermissionSchema = z.object({
    permission: z.record(z.string(), z.array(z.string())),
});
export type UpdateBuiltInRolePermission = z.infer<typeof updateBuiltInRolePermissionSchema>;

export const createCustomRoleSchema = z.object({
    role: z.string().trim().min(1).max(80),
    permission: z.record(z.string(), z.array(z.string())),
});
export type CreateCustomRole = z.infer<typeof createCustomRoleSchema>;

export const updateCustomRoleSchema = z.object({
    roleName: z.string().trim().min(1).max(80).optional(),
    permission: z.record(z.string(), z.array(z.string())),
});
export type UpdateCustomRole = z.infer<typeof updateCustomRoleSchema>;
