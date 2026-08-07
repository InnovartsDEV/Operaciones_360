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

// Permission DATA (who can do what) lives in @repo/shared, shared with
// apps/api's own lib/access-control.ts — but `ac`/roles themselves are
// built locally here; see @repo/shared's access-control.ts for why.
//
// Only two org roles: admin (full control) and member (limited). No owner —
// `creatorRole: 'admin'` in the organization plugin makes the org creator an
// admin directly (see apps/api/src/lib/Auth.ts).
const statement = { ...defaultStatements, ...customStatement } as const;

export const ac = createAccessControl(statement);

export const adminRole = ac.newRole({ ...adminPermissions, ...adminAc.statements });
export const memberRole = ac.newRole({ ...memberPermissions, ...memberAc.statements });

// Separate access-control system for the `admin` plugin's *global* role
// (User.role) — unrelated to the org-scoped `ac` above. See the twin
// apps/api file for why `superadmin` needs its own roles entry here.
export const globalAc = createAccessControl(globalStatements);
export const superadminRole = globalAc.newRole(globalAdminAc.statements);

// Zero admin-plugin powers — see the twin apps/api file for why this role
// exists at all (client-portal accounts, User.role = 'client').
export const clientRole = globalAc.newRole({});
