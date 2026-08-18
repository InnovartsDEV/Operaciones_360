import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AuthBranding } from '@repo/shared';
import { apiClient } from './api-client';

export const authBrandingQueryKey = ['auth-branding'] as const;

export const DEFAULT_AUTH_BRANDING: AuthBranding = {
    authGradientFrom: '#f97316',
    authGradientTo: '#fb923c',
    particleColor: '#f97316',
    passwordMinLength: 8,
};

export function useAuthBranding() {
    const { data } = useQuery({
        queryKey: authBrandingQueryKey,
        queryFn: () => apiClient.get<AuthBranding>('/api/public/system-settings'),
        retry: false,
        staleTime: Infinity,
    });

    return data ?? DEFAULT_AUTH_BRANDING;
}

const STYLE_ELEMENT_ID = 'auth-branding-override';

export function useApplyAuthBranding(branding: AuthBranding) {
    useEffect(() => {
        const style = document.createElement('style');
        style.id = STYLE_ELEMENT_ID;
        const color = branding.authGradientFrom;
        style.textContent = `:root { --primary: ${color}; --ring: ${color}; }\n.dark { --primary: ${color}; --ring: ${color}; }`;
        document.head.appendChild(style);
        return () => style.remove();
    }, [branding.authGradientFrom]);
}