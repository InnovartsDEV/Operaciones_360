import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { Parameter, ParameterType, WasteRequestCatalogs } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { apiClient } from './api-client';
import { STALE } from './query-config';

export { WASTE_REQUEST_CATALOG_CODES };

function useParameterType(code: string) {
    const { data: types } = useQuery({
        queryKey: ['parameter-types'],
        queryFn: () => apiClient.get<ParameterType[]>('/api/parameter-types'),
        staleTime: STALE.reference,
    });
    return types?.find((type) => type.code === code);
}

export function useParametersForType(code: string, options?: { includeInactive?: boolean }) {
    const type = useParameterType(code);
    const query = useQuery({
        queryKey: ['parameters', type?.id],
        queryFn: () => apiClient.get<Parameter[]>(`/api/parameters?parameterTypeId=${type!.id}`),
        enabled: !!type,
        staleTime: STALE.reference,
    });
    return {
        ...query,
        data: options?.includeInactive
            ? query.data
            : query.data?.filter((parameter) => parameter.active),
    };
}

export const wasteRequestCatalogsQueryKey = ['waste-request-catalogs'] as const;

export const wasteRequestCatalogsQuery = {
    queryKey: wasteRequestCatalogsQueryKey,
    queryFn: () => apiClient.get<WasteRequestCatalogs>('/api/waste-requests/catalogs'),
    staleTime: STALE.reference,
};

export function useWasteRequestCatalogs() {
    return useQuery(wasteRequestCatalogsQuery);
}

export function prefetchWasteRequestCatalogs(queryClient: QueryClient) {
    return queryClient.ensureQueryData(wasteRequestCatalogsQuery);
}
