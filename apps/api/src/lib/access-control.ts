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
  basculaPermissions,
  comercialPermissions,
  customStatement,
  memberPermissions,
} from '@repo/shared';

const statement = { ...defaultStatements, ...customStatement } as const;

export const ac = createAccessControl(statement);

export const adminRole = ac.newRole({
  ...adminAc.statements,
  ...adminPermissions,
});
export const memberRole = ac.newRole({
  ...memberAc.statements,
  ...memberPermissions,
});
export const comercialRole = ac.newRole({
  ...memberAc.statements,
  ...comercialPermissions,
});
export const basculaRole = ac.newRole({
  ...memberAc.statements,
  ...basculaPermissions,
});

export const globalAc = createAccessControl(globalStatements);
export const superadminRole = globalAc.newRole(globalAdminAc.statements);

export const clientRole = globalAc.newRole({});
export const driverRole = globalAc.newRole({});
