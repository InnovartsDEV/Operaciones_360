import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { OrganizationBranding } from '@repo/shared';
import { apiClient } from './api-client';
import { authClient } from './auth-client';

export const organizationBrandingQueryKey = (organizationId: string | undefined) =>
    ['organization-branding', organizationId] as const;

export function useOrganizationBranding() {
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;

    return useQuery({
        queryKey: organizationBrandingQueryKey(organizationId),
        queryFn: () => apiClient.get<OrganizationBranding>('/api/organization/branding'),
        enabled: !!organizationId,
    });
}

const STYLE_ELEMENT_ID = 'org-branding-override';

export function applyBranding(branding: OrganizationBranding | null | undefined) {
    const existing = document.getElementById(STYLE_ELEMENT_ID);
    if (!existing) {
        const style = document.createElement('style');
        style.id = STYLE_ELEMENT_ID;
        document.head.appendChild(style);
    }
    const style = document.getElementById(STYLE_ELEMENT_ID)!;

    const primary = branding?.primaryColor?.trim() ?? '';
    const secondary = branding?.secondaryColor?.trim() ?? '';

    const rules: string[] = [];
    if (primary) {
        rules.push(`--primary: ${primary};`);
        rules.push(`--ring: ${primary};`);
        rules.push(`--sidebar-primary: ${primary};`);
        rules.push(`--sidebar-ring: ${primary};`);
    }
    if (secondary) {
        rules.push(`--secondary: ${secondary};`);
    }

    if (rules.length === 0) {
        style.textContent = '';
        return;
    }

    style.textContent = `:root { ${rules.join(' ')} }\n.dark { ${rules.join(' ')} }`;
}

export function useApplyBrandingValue(branding: OrganizationBranding | null | undefined) {
    useEffect(() => {
        applyBranding(branding ?? null);
        return () => applyBranding(null);
    }, [branding]);
}

export function useApplyBranding() {
    const { data: branding } = useOrganizationBranding();
    useApplyBrandingValue(branding);
}

export function useInvalidateBranding() {
    const queryClient = useQueryClient();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;
    return () =>
        queryClient.invalidateQueries({
            queryKey: organizationBrandingQueryKey(organizationId),
        });
}