import { queryOptions } from '@tanstack/react-query';
import { authClient } from './auth-client';

export const sessionQueryKey = ['session'] as const;

export function sessionQueryOptions() {
    return queryOptions({
        queryKey: sessionQueryKey,
        queryFn: async () => {
            const { data } = await authClient.getSession();
            return data;
        },
    });
}
