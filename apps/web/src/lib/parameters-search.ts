import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { PARAMETER_LIST_MAX_LIMIT } from '@repo/shared';
import type { Parameter } from '@repo/shared';
import { apiClient } from './api-client';
import { STALE } from './query-config';

type ParameterPage = { items: Parameter[]; total: number };

export const PARAMETER_SEARCH_PAGE_SIZE = 30;

export function useParameterSearch(
    code: string,
    { search, active = true, pageSize = PARAMETER_SEARCH_PAGE_SIZE, enabled = true }: {
        search: string;
        active?: boolean;
        pageSize?: number;
        enabled?: boolean;
    },
) {
    const term = search.trim();
    const query = useInfiniteQuery({
        queryKey: ['parameter-search', code, term, active, pageSize],
        queryFn: ({ pageParam }) => {
            const params = new URLSearchParams({
                parameterTypeCode: code,
                sort: 'name',
                limit: String(pageSize),
                offset: String(pageParam),
                active: String(active),
            });
            if (term) params.set('search', term);
            return apiClient.get<ParameterPage>(`/api/parameters?${params.toString()}`);
        },
        initialPageParam: 0,
        getNextPageParam: (lastPage, pages) => {
            const loaded = pages.reduce((count, page) => count + page.items.length, 0);
            return loaded < lastPage.total ? loaded : undefined;
        },
        enabled,
        staleTime: STALE.reference,
        placeholderData: keepPreviousData,
    });
    const items = query.data?.pages.flatMap((page) => page.items) ?? [];
    const total = query.data?.pages[0]?.total ?? 0;
    return {
        items,
        total,
        hasNextPage: query.hasNextPage,
        fetchNextPage: query.fetchNextPage,
        isFetchingNextPage: query.isFetchingNextPage,
        isPending: query.isPending,
        isFetching: query.isFetching,
        error: query.error,
    };
}

function chunk<T>(values: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let index = 0; index < values.length; index += size) {
        chunks.push(values.slice(index, index + size));
    }
    return chunks;
}

export function useParametersByIds(ids: readonly (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))].sort();
    const query = useQuery({
        queryKey: ['parameters-by-ids', unique.join(',')],
        queryFn: async () => {
            const pages = await Promise.all(
                chunk(unique, PARAMETER_LIST_MAX_LIMIT).map((group) =>
                    apiClient.get<Parameter[]>(`/api/parameters?ids=${group.join(',')}`),
                ),
            );
            return pages.flat();
        },
        enabled: unique.length > 0,
        staleTime: STALE.reference,
        placeholderData: keepPreviousData,
    });
    const byId = new Map((query.data ?? []).map((parameter) => [parameter.id, parameter]));
    return { byId, nameOf: (id: string) => byId.get(id)?.name ?? null, isPending: query.isPending && unique.length > 0 };
}
