import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { DisposalSite } from '@repo/shared';
import { apiClient } from './api-client';
import { STALE } from './query-config';

export const disposalSitesQueryKey = ['disposal-sites'] as const;

export function useDisposalSiteByWasteType() {
    const { data, isLoading } = useQuery({
        queryKey: disposalSitesQueryKey,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
        staleTime: STALE.reference,
    });

    const map = useMemo(() => {
        const result = new Map<string, DisposalSite>();
        for (const site of data ?? []) {
            for (const link of site.wasteTypes ?? []) {
                result.set(link.wasteTypeId, site);
            }
        }
        return result;
    }, [data]);

    return { map, isLoading };
}
