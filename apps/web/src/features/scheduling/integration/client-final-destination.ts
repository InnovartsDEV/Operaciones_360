import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { schedulingKeys } from '../api/query-keys';

export function useClientFinalDestinations(clientIds: string[]) {
    return useQuery({
        queryKey: schedulingKeys.clientFinalDestinations(clientIds),
        queryFn: () =>
            apiClient.get<Record<string, string[]>>(
                `/api/fixed-routes/client-final-destinations?clientIds=${clientIds.map(encodeURIComponent).join(',')}`,
            ),
        enabled: clientIds.length > 0,
    });
}
