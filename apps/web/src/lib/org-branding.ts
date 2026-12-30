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

function parseHexColor(value: string): [number, number, number] | null {
    const hex = value.trim().replace(/^#/, '');
    if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(hex)) return null;
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    return [
        parseInt(full.slice(0, 2), 16) / 255,
        parseInt(full.slice(2, 4), 16) / 255,
        parseInt(full.slice(4, 6), 16) / 255,
    ];
}

function foregroundFor(color: string): string | null {
    const rgb = parseHexColor(color);
    if (!rgb) return null;
    const [r, g, b] = rgb.map((channel) =>
        channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4),
    );
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance > 0.38 ? '#18181b' : '#fafafa';
}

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
        const primaryForeground = foregroundFor(primary);
        rules.push(`--primary: ${primary};`);
        rules.push(`--ring: ${primary};`);
        rules.push(`--sidebar-primary: ${primary};`);
        rules.push(`--sidebar-ring: ${primary};`);
        if (primaryForeground) {
            rules.push(`--primary-foreground: ${primaryForeground};`);
            rules.push(`--sidebar-primary-foreground: ${primaryForeground};`);
        }
    }
    if (secondary) {
        const secondaryForeground = foregroundFor(secondary);
        rules.push(`--secondary: ${secondary};`);
        if (secondaryForeground) rules.push(`--secondary-foreground: ${secondaryForeground};`);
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