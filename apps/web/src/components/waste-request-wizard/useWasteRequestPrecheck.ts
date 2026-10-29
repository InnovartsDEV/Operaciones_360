import { useQuery } from '@tanstack/react-query';
import type { WasteRequestPrecheckResult } from '@repo/shared';
export function useWasteRequestPrecheck(
    subjectKey: string,
    onPrecheck: () => Promise<WasteRequestPrecheckResult>,
) {
    const query = useQuery({
        queryKey: ['waste-request-precheck', subjectKey],
        queryFn: () => onPrecheck(),
        enabled: subjectKey.length > 0,
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: false,
    });

    return {
        result: subjectKey.length > 0 ? (query.data ?? null) : null,
        isChecking: query.isFetching,
        error: query.error ? ((query.error as Error).message ?? 'No se pudo validar el cliente.') : null,
    };
}
