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
]);

export const QUERY_CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 7;

export function isBrowserOffline() {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
}
