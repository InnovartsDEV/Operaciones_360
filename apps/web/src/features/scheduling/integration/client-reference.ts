import { useQuery } from '@tanstack/react-query';
import type { ClientRecurringReference } from '@repo/shared';
import { apiClient } from '@/lib/api-client';

/**
 * Recurrence/location hints the host app knows about a client, served by this
 * module's own endpoint and resolved behind RECURRING_DEMAND_PORT on the API.
 * The host's data source (today: bioger-360 waste requests) is swapped by
 * rebinding that port — this feature never queries it directly.
 */
export function useClientReference(clientId: string) {
    return useQuery({
        queryKey: ['fixed-route-client-reference', clientId] as const,
        queryFn: () =>
            apiClient.get<ClientRecurringReference | null>(
                `/api/fixed-routes/client-reference/${encodeURIComponent(clientId)}`,
            ),
    });
}
