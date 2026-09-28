import type { PrismaClient } from '@prisma/client';
import { customStatement } from '@repo/shared';
import {
  adminRole,
  basculaRole,
  comercialRole,
  memberRole,
} from './access-control';

export const BUILT_IN_ROLE_NAMES = [
  'admin',
  'member',
  'comercial',
  'bascula',
] as const;
export type BuiltInRoleName = (typeof BUILT_IN_ROLE_NAMES)[number];

export function isBuiltInRoleName(role: string): role is BuiltInRoleName {
  return (BUILT_IN_ROLE_NAMES as readonly string[]).includes(role);
}

const BUILT_IN_ROLES = {
  admin: adminRole,
  member: memberRole,
  comercial: comercialRole,
  bascula: basculaRole,
} as const;

export function baseBuiltInPermission(
  role: BuiltInRoleName,
): Record<string, string[]> {
  return BUILT_IN_ROLES[role].statements as unknown as Record<string, string[]>;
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

export function applyRoleOverride(
  base: Record<string, string[]>,
  override: Record<string, string[]> | undefined,
): Record<string, string[]> {
  if (!override) return base;
  const appResources = new Set(Object.keys(customStatement));
  const appOverride = Object.fromEntries(
    Object.entries(override).filter(([resource]) => appResources.has(resource)),
  );
  return { ...base, ...appOverride };
}

export function toStoredOverride(
  permission: Record<string, string[]>,
): Record<string, string[]> {
  return Object.fromEntries(
    Object.keys(customStatement).map((resource) => [
      resource,
      permission[resource] ?? [],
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
    permission: applyRoleOverride(
      baseBuiltInPermission(name),
      overrides.get(name),
    ),
  }));
  const custom: EffectiveRole[] = customRoles.map((row) => ({
    name: row.role,
    permission: JSON.parse(row.permission) as Record<string, string[]>,
  }));
  return [...builtIn, ...custom];
}
