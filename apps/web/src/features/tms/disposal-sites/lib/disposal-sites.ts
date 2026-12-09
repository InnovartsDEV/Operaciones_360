import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { DisposalSite, TreatmentWithWasteTypes } from '@repo/shared';
import { apiClient } from '../../../../lib/api-client';
import { STALE } from '../../../../lib/query-config';

export const disposalSitesQueryKey = ['disposal-sites'] as const;

export type ResolvedDisposalSite = { id: string; code: string; name: string; active?: boolean };

export function resolveTreatmentDisposalSite(
    treatments: TreatmentWithWasteTypes[] | undefined,
    wasteTypeId: string | null | undefined,
    treatmentId: string | null | undefined,
): ResolvedDisposalSite | null {
    if (!wasteTypeId || !treatmentId) return null;
    const treatment = treatments?.find((item) => item.id === treatmentId);
    const link = treatment?.wasteTypes.find((item) => item.wasteTypeId === wasteTypeId);
    return link?.disposalSite ?? null;
}

export function useTreatmentDisposalSiteResolver(treatments: TreatmentWithWasteTypes[] | undefined) {
    const { data: sites } = useQuery({
        queryKey: disposalSitesQueryKey,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
        staleTime: STALE.reference,
    });

    return useCallback(
        (
            wasteTypeId: string | null | undefined,
            treatmentId: string | null | undefined,
        ): ResolvedDisposalSite | null => {
            const site = resolveTreatmentDisposalSite(treatments, wasteTypeId, treatmentId);
            if (!site) return null;
            const active = sites?.find((item) => item.id === site.id)?.active;
            return active === undefined ? site : { ...site, active };
        },
        [treatments, sites],
    );
}
