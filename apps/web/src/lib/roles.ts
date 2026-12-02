export function isSuperAdmin(role: string | string[] | undefined | null) {
    if (!role) return false;
    const roles = Array.isArray(role) ? role : role.split(',');
    return roles.includes('superadmin');
}

export function isOrgAdmin(memberRole: string | undefined | null) {
    return (memberRole ?? '').split(',').some((role) => role.trim() === 'admin');
}

export function isClient(role: string | string[] | undefined | null) {
    if (!role) return false;
    const roles = Array.isArray(role) ? role : role.split(',');
    return roles.includes('client');
}

export function isDriver(role: string | string[] | undefined | null) {
    if (!role) return false;
    const roles = Array.isArray(role) ? role : role.split(',');
    return roles.includes('driver');
}

export function externalHomePath(role: string | string[] | undefined | null) {
    if (isClient(role)) return '/portal' as const;
    if (isDriver(role)) return '/conductor/perfil' as const;
    return null;
}
