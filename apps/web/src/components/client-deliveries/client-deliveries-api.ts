import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { ClientDeliveryReference, ClientRecurringDelivery, WasteRequestCatalogs } from '@repo/shared';
import { apiClient } from '@/lib/api-client';
import { STALE } from '@/lib/query-config';
import { portalServiceKeys } from '@/lib/portal-services';

export function deliveriesBasePath(organizationId: string) {
    return `/api/client-portal/organizations/${organizationId}/deliveries`;
}

export const clientDeliveryKeys = {
    references: (organizationId: string) => ['client-deliveries', organizationId, 'references'] as const,
    recurring: (organizationId: string) => ['client-deliveries', organizationId, 'recurring'] as const,
    units: (organizationId: string) => ['client-deliveries', organizationId, 'units'] as const,
};

export function useDeliveryReferences(organizationId: string) {
    return useQuery({
        queryKey: clientDeliveryKeys.references(organizationId),
        queryFn: () => apiClient.get<ClientDeliveryReference[]>(`${deliveriesBasePath(organizationId)}/references`),
    });
}

export function useRecurringDeliveries(organizationId: string) {
    return useQuery({
        queryKey: clientDeliveryKeys.recurring(organizationId),
        queryFn: () => apiClient.get<ClientRecurringDelivery[]>(`${deliveriesBasePath(organizationId)}/recurring`),
    });
}

export function useDeliveryUnits(organizationId: string) {
    return useQuery({
        queryKey: clientDeliveryKeys.units(organizationId),
        queryFn: async () => {
            const catalogs = await apiClient.get<WasteRequestCatalogs>(
                `/api/client-portal/organizations/${organizationId}/catalogs`,
            );
            return catalogs.measurementUnit;
        },
        staleTime: STALE.reference,
    });
}

export async function invalidateDeliveries(queryClient: QueryClient, organizationId: string) {
    await Promise.all([
        queryClient.invalidateQueries({ queryKey: portalServiceKeys.all }),
        queryClient.invalidateQueries({ queryKey: clientDeliveryKeys.recurring(organizationId) }),
    ]);
}
