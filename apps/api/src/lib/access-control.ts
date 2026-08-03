import { createAccessControl } from 'better-auth/plugins/access';
import {
  adminAc,
  defaultStatements,
  memberAc,
} from 'better-auth/plugins/organization/access';
import {
  defaultStatements as globalStatements,
  adminAc as globalAdminAc,
} from 'better-auth/plugins/admin/access';
import {
  adminPermissions,
  customStatement,
  memberPermissions,
} from '@repo/shared';

// Only two org roles: admin (full control) and member (limited). No owner —
// `creatorRole: 'admin'` in the organization plugin (see ./Auth.ts) makes the
// org creator an admin directly.
const statement = { ...defaultStatements, ...customStatement } as const;

export const ac = createAccessControl(statement);

export const adminRole = ac.newRole({
  ...adminPermissions,
  ...adminAc.statements,
});
export const memberRole = ac.newRole({
  ...memberPermissions,
  ...memberAc.statements,
});

// Separate access-control system for the `admin` plugin's *global* role
// (User.role) — unrelated to the org-scoped `ac` above. `adminRoles` values
// must be keys of this plugin's own `roles` map, which is why `superadmin`
// needs to be defined here even though it reuses better-auth's built-in
// admin permission set verbatim (we're renaming the role, not its powers).
export const globalAc = createAccessControl(globalStatements);
export const superadminRole = globalAc.newRole(globalAdminAc.statements);
