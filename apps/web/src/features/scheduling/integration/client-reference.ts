import { useQuery } from '@tanstack/react-query';
import type { ClientRecurringReference } from '@repo/shared';
import { apiClient } from '@/lib/api-client';

export function useClientReference(clientId: string) {
    return useQuery({
        queryKey: ['fixed-route-client-reference', clientId] as const,
        queryFn: () =>
            apiClient.get<ClientRecurringReference | null>(
                `/api/route-templates/client-reference/${encodeURIComponent(clientId)}`,
            ),
    });
}
