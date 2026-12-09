import { useQuery } from '@tanstack/react-query';
import { authClient } from './auth-client';
import { apiClient } from './api-client';
import type { ClientPortalOrganization } from './portal';

export const ORGANIZATION_NAME_FALLBACK = 'la empresa';

export function useOrganizationName(): string {
    const { data: activeOrganization, isPending } = authClient.useActiveOrganization();
    const { data: portalOrganizations } = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/customer-portal/organizations'),
        enabled: !isPending && !activeOrganization && window.location.pathname.startsWith('/portal'),
    });
    const portalName = portalOrganizations?.length === 1 ? portalOrganizations[0].organizationName : null;
    return activeOrganization?.name?.trim() || portalName?.trim() || ORGANIZATION_NAME_FALLBACK;
}
