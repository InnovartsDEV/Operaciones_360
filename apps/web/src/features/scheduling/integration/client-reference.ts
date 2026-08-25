import { useQuery } from '@tanstack/react-query';
import type { WasteRequest } from '@repo/shared';
import { apiClient } from '@/lib/api-client';

type WasteRequestsResponse = { items: WasteRequest[]; total: number };

/**
 * The one host-app dependency of this module's fixed-route stop editor:
 * looks up a client's most recent waste-request pickup location to prefill
 * a route stop's coordinates. When this module is extracted, re-implement
 * against whatever the host app's request/pickup data source is.
 */
export function useClientReference(clientId: string) {
    return useQuery({
        queryKey: ['waste-requests-reference', clientId],
        queryFn: () =>
            apiClient.get<WasteRequestsResponse>(
                `/api/waste-requests?clientId=${encodeURIComponent(clientId)}&limit=1`,
            ),
    });
}
