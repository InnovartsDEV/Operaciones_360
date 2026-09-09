import { queryOptions } from '@tanstack/react-query';
import { authClient } from './auth-client';
import { STALE } from './query-config';

export const sessionQueryKey = ['session'] as const;

export function sessionQueryOptions() {
    return queryOptions({
        queryKey: sessionQueryKey,
        queryFn: async () => {
            const { data } = await authClient.getSession();
            return data;
        },
        staleTime: STALE.session,
    });
}
