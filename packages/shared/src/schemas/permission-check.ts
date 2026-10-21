import { z } from 'zod';
import { customStatement } from '../access-control';

const statement: Record<string, readonly string[]> = customStatement;

export function isKnownPermission(resource: string, action: string): boolean {
    return statement[resource]?.includes(action) ?? false;
}

export const permissionCheckItemSchema = z
    .object({
        resource: z.string().min(1),
        action: z.string().min(1),
    })
    .refine((item) => isKnownPermission(item.resource, item.action), {
        message: 'Permiso desconocido',
    });
export type PermissionCheckItem = z.infer<typeof permissionCheckItemSchema>;

export const permissionCheckSchema = z.object({
    checks: z.array(permissionCheckItemSchema).min(1).max(100),
});
export type PermissionCheck = z.infer<typeof permissionCheckSchema>;

export const permissionCheckQuerySchema = permissionCheckItemSchema;
export type PermissionCheckQuery = z.infer<typeof permissionCheckQuerySchema>;
