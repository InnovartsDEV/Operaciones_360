import { useQueries, useQuery } from '@tanstack/react-query';
import type { WasteRequestCarteraStatus } from '@repo/shared';
import { apiClient } from '@/lib/api-client';

const CARTERA_STALE_TIME_MS = 2 * 60 * 1000;

function carteraQuery(clientId: string) {
    return {
        queryKey: ['scheduling-client-cartera', clientId] as const,
        queryFn: () =>
            apiClient.get<WasteRequestCarteraStatus>(
                `/api/integrations/siesa/clients/${encodeURIComponent(clientId)}/cartera-status`,
            ),
        enabled: !!clientId,
        staleTime: CARTERA_STALE_TIME_MS,
        retry: false,
    };
}

export function useClientCartera(clientId: string) {
    return useQuery(carteraQuery(clientId));
}

export function useClientsOverdueCount(clientIds: string[]) {
    return useQueries({
        queries: clientIds.map((clientId) => carteraQuery(clientId)),
        combine: (results) =>
            results.filter((result) => result.data?.hasOverdue && !result.data.checkFailed).length,
    });
}
