
// Permission catalog for this app's own resources (org-scoped roles: admin/member).
// Merged with better-auth's built-in org statements (organization/member/invitation/
// team/ac) in apps/web + apps/api's access-control.ts twins.
//
// To add a new permission (not just create/update/delete — any string action
// works, e.g. `toggleActive`, `export`, `read`):
//   1. Add the action to the resource's array here.
//   2. Grant it in `adminPermissions` (default: yes) and `memberPermissions`
//      (default: no, unless the role should have it).
//   3. Gate the apps/api endpoint with
//      `@MemberHasPermission({ permissions: { resource: ['action'] } })`.
//   4. Nothing to change in apps/web — roles.tsx reads this object
//      dynamically for the create-role form and the permission matrix.
export const customStatement = {
    parameter: ['create', 'update', 'delete', 'toggleActive'],
    parameterType: ['create', 'update', 'delete'],
    area: ['create', 'update', 'delete', 'toggleActive', 'assignMember'],
    auditLog: ['read'],
    role: ['toggleActive'],
    zone: ['create', 'update', 'delete', 'toggleActive'],
    disposalSite: ['create', 'update', 'delete', 'toggleActive'],
    scale: ['create', 'update', 'delete', 'toggleActive'],
    client: ['create', 'update', 'delete', 'toggleActive'],
    siesa: ['sync', 'read'],
    wasteRequest: ['create', 'read', 'update', 'delete', 'export', 'validateClient', 'manageNotificationSettings'],
    tariff: ['create', 'update', 'delete', 'toggleActive', 'assign'],
} as const;

export const adminPermissions = {
    parameter: ['create', 'update', 'delete', 'toggleActive'],
    parameterType: ['create', 'update', 'delete'],
    area: ['create', 'update', 'delete', 'toggleActive', 'assignMember'],
    auditLog: ['read'],
    role: ['toggleActive'],
    zone: ['create', 'update', 'delete', 'toggleActive'],
    disposalSite: ['create', 'update', 'delete', 'toggleActive'],
    scale: ['create', 'update', 'delete', 'toggleActive'],
    client: ['create', 'update', 'delete', 'toggleActive'],
    siesa: ['sync', 'read'],
    wasteRequest: ['create', 'read', 'update', 'delete', 'export', 'validateClient', 'manageNotificationSettings'],
    tariff: ['create', 'update', 'delete', 'toggleActive', 'assign'],
} as const;

export const memberPermissions = {
    parameter: ['create'],
    parameterType: [],
    area: [],
    wasteRequest: ['create', 'read'],
} as const;
