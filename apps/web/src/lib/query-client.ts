import { QueryClient, onlineManager } from '@tanstack/react-query';
import { QUERY_CACHE_MAX_AGE } from './offline';
import { STALE } from './query-config';

onlineManager.setEventListener((setOnline) => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
        window.removeEventListener('online', update);
        window.removeEventListener('offline', update);
    };
});

export const queryClient = new QueryClient({
    defaultOptions: {
        queries: { retry: false, staleTime: STALE.transactional, gcTime: QUERY_CACHE_MAX_AGE },
        mutations: { networkMode: 'always' },
    },
});

const REFERENCE_KEYS = [
    'parameter-types',
    'parameters',
    'disposal-sites',
    'areas',
    'zones',
    'roles',
    'treatments',
    'waste-request-catalogs',
];

const OPERATIONAL_KEYS = [
    'vehicles',
    'drivers',
    'driver-crew-members',
    'transportation-companies',
    'vehicle-assignments',
    'fixed-routes',
    'members',
];

const SESSION_KEYS = ['session', 'active-member'];

for (const key of REFERENCE_KEYS) {
    queryClient.setQueryDefaults([key], { staleTime: STALE.reference });
}
for (const key of OPERATIONAL_KEYS) {
    queryClient.setQueryDefaults([key], { staleTime: STALE.operational });
}
for (const key of SESSION_KEYS) {
    queryClient.setQueryDefaults([key], { staleTime: STALE.session });
}
