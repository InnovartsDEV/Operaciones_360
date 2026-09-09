import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { Parameter, ParameterType } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { apiClient } from './api-client';
import { STALE } from './query-config';
import type { Catalogs } from '../components/waste-request-wizard/types';

export { WASTE_REQUEST_CATALOG_CODES };

function useParameterType(code: string) {
    const { data: types } = useQuery({
        queryKey: ['parameter-types'],
        queryFn: () => apiClient.get<ParameterType[]>('/api/parameter-types'),
        staleTime: STALE.reference,
    });
    return types?.find((type) => type.code === code);
}

export function useParametersForType(code: string) {
    const type = useParameterType(code);
    const query = useQuery({
        queryKey: ['parameters', type?.id],
        queryFn: () => apiClient.get<Parameter[]>(`/api/parameters?parameterTypeId=${type!.id}`),
        enabled: !!type,
        staleTime: STALE.reference,
    });
    return { ...query, data: query.data?.filter((parameter) => parameter.active) };
}

export const wasteRequestCatalogsQuery = {
    queryKey: ['waste-request-catalogs'] as const,
    queryFn: () => apiClient.get<Catalogs>('/api/waste-requests/catalogs'),
    staleTime: STALE.reference,
};

export function useWasteRequestCatalogs() {
    return useQuery(wasteRequestCatalogsQuery);
}

export function prefetchWasteRequestCatalogs(queryClient: QueryClient) {
    return queryClient.ensureQueryData(wasteRequestCatalogsQuery);
}
