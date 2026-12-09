import { useQuery, type QueryClient } from '@tanstack/react-query';
import type {
    ClientDeliveryCarteraStatus,
    ClientDeliveryReference,
    ClientRecurringDelivery,
    DeliveryProposal,
    WasteRequestCatalogs,
} from '@repo/shared';
import { apiClient } from '@/lib/api-client';
import { STALE } from '@/lib/query-config';
import { portalServiceKeys } from '@/features/pom/customer-portal/lib/portal-services';

export function deliveriesBasePath(organizationId: string) {
    return `/api/customer-portal/organizations/${organizationId}/deliveries`;
}

export const clientDeliveryKeys = {
    references: (organizationId: string) => ['client-deliveries', organizationId, 'references'] as const,
    recurring: (organizationId: string) => ['client-deliveries', organizationId, 'recurring'] as const,
    proposals: (organizationId: string) => ['client-deliveries', organizationId, 'proposals'] as const,
    units: (organizationId: string) => ['client-deliveries', organizationId, 'units'] as const,
    carteraStatus: (organizationId: string) => ['client-deliveries', organizationId, 'cartera-status'] as const,
};

export function useDeliveryCarteraStatus(organizationId: string, enabled = true) {
    return useQuery({
        enabled,
        queryKey: clientDeliveryKeys.carteraStatus(organizationId),
        queryFn: () =>
            apiClient.get<ClientDeliveryCarteraStatus>(`${deliveriesBasePath(organizationId)}/cartera-status`),
    });
}

export function useDeliveryReferences(organizationId: string, enabled = true) {
    return useQuery({
        enabled,
        queryKey: clientDeliveryKeys.references(organizationId),
        queryFn: () => apiClient.get<ClientDeliveryReference[]>(`${deliveriesBasePath(organizationId)}/references`),
    });
}

export function useRecurringDeliveries(organizationId: string, enabled = true) {
    return useQuery({
        enabled,
        queryKey: clientDeliveryKeys.recurring(organizationId),
        queryFn: () => apiClient.get<ClientRecurringDelivery[]>(`${deliveriesBasePath(organizationId)}/recurring`),
    });
}

export function useDeliveryProposals(organizationId: string, enabled = true) {
    return useQuery({
        enabled,
        queryKey: clientDeliveryKeys.proposals(organizationId),
        queryFn: () => apiClient.get<DeliveryProposal[]>(`${deliveriesBasePath(organizationId)}/proposals`),
    });
}

export function useDeliveryUnits(organizationId: string) {
    return useQuery({
        queryKey: clientDeliveryKeys.units(organizationId),
        queryFn: async () => {
            const catalogs = await apiClient.get<WasteRequestCatalogs>(
                `/api/customer-portal/organizations/${organizationId}/catalogs`,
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
        queryClient.invalidateQueries({ queryKey: clientDeliveryKeys.proposals(organizationId) }),
    ]);
}
