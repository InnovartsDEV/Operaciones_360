export const PERSISTED_QUERY_ROOTS = new Set<string>([
    'session',
    'roles',
    'active-member',
    'vehicles',
    'drivers',
    'driver-crew-members',
    'transportation-companies',
    'vehicle-assignments',
    'fixed-routes',
    'route-schedule',
    'disposal-sites',
    'parameters',
    'parameter-types',
    'route-road',
    'client',
    'driver-portal',
]);

export const QUERY_CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 7;

export const OFFLINE_CAPABLE_ROUTES = ['/route-schedule', '/fixed-routes'] as const;

export function isOfflineCapablePath(pathname: string) {
    return OFFLINE_CAPABLE_ROUTES.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`),
    );
}

export function isBrowserOffline() {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
}
