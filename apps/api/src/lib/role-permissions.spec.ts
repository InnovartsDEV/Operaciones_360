import type { PrismaClient } from '@prisma/client';
import { adminPermissions, customStatement } from '@repo/shared';
import {
  BUILT_IN_ROLE_NAMES,
  applyRoleOverride,
  getEffectiveRoles,
  toStoredOverride,
  type BuiltInRoleName,
} from './role-permissions';

jest.mock('./access-control', () => {
  const shared: typeof import('@repo/shared') =
    jest.requireActual('@repo/shared');
  const orgStatements = { organization: ['update'], invitation: ['create'] };
  const role = (permissions: object) => ({
    statements: { ...orgStatements, ...permissions },
  });
  return {
    adminRole: role(shared.adminPermissions),
    memberRole: role(shared.memberPermissions),
    comercialRole: role(shared.comercialPermissions),
    basculaRole: role(shared.basculaPermissions),
  };
});

const WEIGHING = ['read', 'registerEntry', 'registerExit'];
const ADMIN_WEIGHING = [...WEIGHING, 'adjustAllocation'];

function legacyAdminOverride(): Record<string, string[]> {
  const override: Record<string, string[]> = Object.fromEntries(
    Object.entries(adminPermissions)
      .filter(([resource]) => resource !== 'weighing')
      .map(([resource, actions]) => [resource, [...actions]]),
  );
  override.auditLog = [];
  return override;
}

async function effective(
  overrides: [BuiltInRoleName, Record<string, string[]>][] = [],
  customRoles: { role: string; permission: string }[] = [],
) {
  const prisma = {
    rolePermissionOverride: { findMany: jest.fn() },
  } as unknown as PrismaClient;
  return getEffectiveRoles(prisma, 'org-1', customRoles, new Map(overrides));
}

describe('role permissions', () => {
  it('registers bascula as a built-in role', () => {
    expect(BUILT_IN_ROLE_NAMES).toContain('bascula');
  });

  it('grants the bascula role weighing and treatment read only', async () => {
    const roles = await effective();
    const bascula = roles.find((role) => role.name === 'bascula');

    expect(bascula?.permission.weighing).toEqual(WEIGHING);
    expect(bascula?.permission.treatment).toEqual(['read']);
    expect(bascula?.permission.wasteRequest).toBeUndefined();
    expect(bascula?.permission.client).toBeUndefined();
  });

  it('grants weighing to admin without overrides', async () => {
    const roles = await effective();

    expect(
      roles.find((role) => role.name === 'admin')?.permission.weighing,
    ).toEqual(ADMIN_WEIGHING);
  });

  it('keeps weighing for an admin override saved before the resource existed', async () => {
    const roles = await effective([['admin', legacyAdminOverride()]]);
    const admin = roles.find((role) => role.name === 'admin');

    expect(admin?.permission.weighing).toEqual(ADMIN_WEIGHING);
    expect(admin?.permission.auditLog).toEqual([]);
    expect(admin?.permission.organization).toBeDefined();
  });

  it('respects a resource explicitly emptied in the override', async () => {
    const roles = await effective([
      ['admin', { ...legacyAdminOverride(), weighing: [] }],
    ]);

    expect(
      roles.find((role) => role.name === 'admin')?.permission.weighing,
    ).toEqual([]);
  });

  it('fills missing resources of a member override from the base role', async () => {
    const roles = await effective([['member', { parameter: [] }]]);
    const member = roles.find((role) => role.name === 'member');

    expect(member?.permission.parameter).toEqual([]);
    expect(member?.permission.wasteRequest).toEqual(['create', 'read']);
  });

  it('ignores non-app resources stored in an override', () => {
    const result = applyRoleOverride(
      { organization: ['update'], weighing: ['read'] },
      { organization: [], weighing: [] },
    );

    expect(result).toEqual({ organization: ['update'], weighing: [] });
  });

  it('appends custom roles after the built-in ones', async () => {
    const roles = await effective(
      [],
      [{ role: 'auditor', permission: JSON.stringify({ auditLog: ['read'] }) }],
    );

    expect(roles.map((role) => role.name)).toEqual([
      ...BUILT_IN_ROLE_NAMES,
      'auditor',
    ]);
  });

  it('stores every app resource explicitly when saving an override', () => {
    const stored = toStoredOverride({
      weighing: ['read'],
      organization: ['update'],
    });

    expect(Object.keys(stored).sort()).toEqual(
      Object.keys(customStatement).sort(),
    );
    expect(stored.weighing).toEqual(['read']);
    expect(stored.auditLog).toEqual([]);
    expect(stored).not.toHaveProperty('organization');
  });
});
