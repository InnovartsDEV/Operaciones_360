export function isSuperAdmin(role: string | string[] | undefined | null) {
    if (!role) return false;
    const roles = Array.isArray(role) ? role : role.split(',');
    return roles.includes('superadmin');
}

export function isClient(role: string | string[] | undefined | null) {
    if (!role) return false;
    const roles = Array.isArray(role) ? role : role.split(',');
    return roles.includes('client');
}
