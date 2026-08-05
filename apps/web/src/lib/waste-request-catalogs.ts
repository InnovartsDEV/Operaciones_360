import { useQuery } from '@tanstack/react-query';
import type { Parameter, ParameterType } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { apiClient } from './api-client';

export { WASTE_REQUEST_CATALOG_CODES };

// Shared across every catalog lookup on the form — React Query dedupes
// identical query keys, so this only fires one request no matter how many
// useParametersForType() calls are made.
function useParameterType(code: string) {
    const { data: types } = useQuery({
        queryKey: ['parameter-types'],
        queryFn: () => apiClient.get<ParameterType[]>('/api/parameter-types'),
    });
    return types?.find((type) => type.code === code);
}

export function useParametersForType(code: string) {
    const type = useParameterType(code);
    const query = useQuery({
        queryKey: ['parameters', type?.id],
        queryFn: () => apiClient.get<Parameter[]>(`/api/parameters?parameterTypeId=${type!.id}`),
        enabled: !!type,
    });
    return { ...query, data: query.data?.filter((parameter) => parameter.active) };
}
