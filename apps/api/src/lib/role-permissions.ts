import type { PrismaClient } from '@prisma/client';
import { adminRole, memberRole } from './access-control';

export const BUILT_IN_ROLE_NAMES = ['admin', 'member'] as const;
export type BuiltInRoleName = (typeof BUILT_IN_ROLE_NAMES)[number];

export function isBuiltInRoleName(role: string): role is BuiltInRoleName {
  return (BUILT_IN_ROLE_NAMES as readonly string[]).includes(role);
}

export function baseBuiltInPermission(
  role: BuiltInRoleName,
): Record<string, string[]> {
  return (role === 'admin' ? adminRole : memberRole)
    .statements as unknown as Record<string, string[]>;
}

export async function getRoleOverrides(
  prisma: PrismaClient,
  organizationId: string,
): Promise<Map<BuiltInRoleName, Record<string, string[]>>> {
  const rows = await prisma.rolePermissionOverride.findMany({
    where: { organizationId },
  });
  return new Map(
    rows
      .filter((row) => isBuiltInRoleName(row.role))
      .map((row) => [
        row.role as BuiltInRoleName,
        JSON.parse(row.permission) as Record<string, string[]>,
      ]),
  );
}

export type EffectiveRole = {
  name: string;
  permission: Record<string, string[]>;
};

export async function getEffectiveRoles(
  prisma: PrismaClient,
  organizationId: string,
  customRoles: { role: string; permission: string }[],
  preloadedOverrides?: Map<BuiltInRoleName, Record<string, string[]>>,
): Promise<EffectiveRole[]> {
  const overrides =
    preloadedOverrides ?? (await getRoleOverrides(prisma, organizationId));
  const builtIn: EffectiveRole[] = BUILT_IN_ROLE_NAMES.map((name) => ({
    name,
    permission: overrides.get(name) ?? baseBuiltInPermission(name),
  }));
  const custom: EffectiveRole[] = customRoles.map((row) => ({
    name: row.role,
    permission: JSON.parse(row.permission) as Record<string, string[]>,
  }));
  return [...builtIn, ...custom];
}
