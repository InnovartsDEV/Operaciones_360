// User.role is better-auth's global role (admin plugin) — comma-joined when
// a user holds more than one. Distinct from the org-scoped Member.role.
export function isSuperAdmin(role: string | string[] | undefined | null) {
    if (!role) return false;
    const roles = Array.isArray(role) ? role : role.split(',');
    return roles.includes('superadmin');
}

// Client-portal accounts (see apps/api/src/lib/Auth.ts) — no Member row,
// never staff, only ever routed to /portal.
export function isClient(role: string | string[] | undefined | null) {
    if (!role) return false;
    const roles = Array.isArray(role) ? role : role.split(',');
    return roles.includes('client');
}
