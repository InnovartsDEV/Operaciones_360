import { useSyncExternalStore } from 'react';

export function useMediaQuery(query: string) {
    return useSyncExternalStore(
        (onChange) => {
            const mql = window.matchMedia(query);
            mql.addEventListener('change', onChange);
            return () => mql.removeEventListener('change', onChange);
        },
        () => window.matchMedia(query).matches,
        () => false,
    );
}

export const PORTAL_DESKTOP_QUERY = '(min-width: 1024px)';

export function useIsPortalDesktop() {
    return useMediaQuery(PORTAL_DESKTOP_QUERY);
}
