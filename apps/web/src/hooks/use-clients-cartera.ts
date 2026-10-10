import { useQueries } from '@tanstack/react-query';
import type { WasteRequestCarteraStatus } from '@repo/shared';
import { apiClient } from '@/lib/api-client';

const CARTERA_STALE_TIME_MS = 2 * 60 * 1000;

export const clientsCarteraQueryKey = ['client-cartera'] as const;

export type ClientCarteraState =
    | { status: 'loading' }
    | { status: 'overdue' }
    | { status: 'current' }
    | { status: 'unverified' };

function toState(
    isPending: boolean,
    isError: boolean,
    data: WasteRequestCarteraStatus | undefined,
): ClientCarteraState {
    if (isPending) return { status: 'loading' };
    if (isError || !data || data.checkFailed) return { status: 'unverified' };
    return data.hasOverdue ? { status: 'overdue' } : { status: 'current' };
}

export function useClientsCartera(clientIds: string[]) {
    return useQueries({
        queries: clientIds.map((clientId) => ({
            queryKey: [...clientsCarteraQueryKey, clientId] as const,
            queryFn: () =>
                apiClient.get<WasteRequestCarteraStatus>(
                    `/api/siesa/clients/${encodeURIComponent(clientId)}/cartera-status`,
                ),
            staleTime: CARTERA_STALE_TIME_MS,
            retry: false,
        })),
        combine: (results) => {
            const byClientId = new Map<string, ClientCarteraState>();
            results.forEach((result, index) => {
                byClientId.set(
                    clientIds[index],
                    toState(result.isPending, result.isError, result.data),
                );
            });
            return byClientId;
        },
    });
}
