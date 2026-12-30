import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { PARAMETER_LIST_MAX_LIMIT } from '@repo/shared';
import type { WasteType, WasteTypePage } from '@repo/shared';
import { apiClient } from '../../../../lib/api-client';
import { STALE } from '../../../../lib/query-config';

export const wasteTypesQueryKey = ['waste-types'] as const;

export const WASTE_TYPE_SEARCH_PAGE_SIZE = 30;

export function wasteTypesPath(portalOrganizationId?: string): string {
    return portalOrganizationId
        ? `/api/customer-portal/organizations/${encodeURIComponent(portalOrganizationId)}/waste-types`
        : '/api/items';
}

export function wasteTypesPageQuery({
    search,
    respelCode,
    classification,
    active,
    offset,
    pageSize,
}: {
    search: string;
    respelCode?: string;
    classification?: 'RESPEL' | 'ORDINARIO' | 'UNCLASSIFIED';
    active?: boolean;
    offset: number;
    pageSize: number;
}) {
    const term = search.trim();
    const respel = respelCode?.trim() ?? '';
    return {
        queryKey: [
            ...wasteTypesQueryKey,
            'page',
            term,
            respel,
            classification ?? 'all',
            active ?? 'all',
            offset,
            pageSize,
        ] as const,
        queryFn: () => {
            const params = new URLSearchParams({
                sort: 'name',
                limit: String(pageSize),
                offset: String(offset),
            });
            if (active !== undefined) params.set('active', String(active));
            if (term) params.set('search', term);
            if (respel) params.set('respelCode', respel);
            if (classification) params.set('classification', classification);
            return apiClient.get<WasteTypePage>(`/api/items?${params.toString()}`);
        },
        staleTime: STALE.reference,
        placeholderData: keepPreviousData,
    };
}

export function useWasteTypeSearch({
    search,
    active = true,
    pageSize = WASTE_TYPE_SEARCH_PAGE_SIZE,
    enabled = true,
    portalOrganizationId,
}: {
    search: string;
    active?: boolean;
    pageSize?: number;
    enabled?: boolean;
    portalOrganizationId?: string;
}) {
    const term = search.trim();
    const query = useInfiniteQuery({
        queryKey: [...wasteTypesQueryKey, 'search', portalOrganizationId ?? 'internal', term, active, pageSize],
        queryFn: ({ pageParam }) => {
            const params = new URLSearchParams({
                sort: 'name',
                limit: String(pageSize),
                offset: String(pageParam),
                active: String(active),
            });
            if (term) params.set('search', term);
            return apiClient.get<WasteTypePage>(`${wasteTypesPath(portalOrganizationId)}?${params.toString()}`);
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

export function useWasteTypesByIds(ids: readonly (string | null | undefined)[], portalOrganizationId?: string) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))].sort();
    const query = useQuery({
        queryKey: [...wasteTypesQueryKey, 'by-ids', portalOrganizationId ?? 'internal', unique.join(',')],
        queryFn: async () => {
            const pages = await Promise.all(
                chunk(unique, PARAMETER_LIST_MAX_LIMIT).map((group) =>
                    apiClient.get<WasteType[]>(`${wasteTypesPath(portalOrganizationId)}?ids=${group.join(',')}`),
                ),
            );
            return pages.flat();
        },
        enabled: unique.length > 0,
        staleTime: STALE.reference,
        placeholderData: keepPreviousData,
    });
    const byId = new Map((query.data ?? []).map((wasteType) => [wasteType.id, wasteType]));
    return {
        byId,
        nameOf: (id: string) => byId.get(id)?.name ?? null,
        isPending: query.isPending && unique.length > 0,
    };
}
