import { useQuery } from '@tanstack/react-query';
import type { WasteRequestPrecheckResult } from '@repo/shared';
import { useDebouncedValue } from './useDebouncedValue';

const DEBOUNCE_MS = 500;

export function useWasteRequestPrecheck(
    documentNumber: string,
    onPrecheck: (documentNumber: string) => Promise<WasteRequestPrecheckResult>,
) {
    const trimmed = documentNumber.trim();
    const debounced = useDebouncedValue(trimmed, DEBOUNCE_MS);
    const isDebouncing = trimmed !== debounced;

    const query = useQuery({
        queryKey: ['waste-request-precheck', debounced],
        queryFn: () => onPrecheck(debounced),
        enabled: debounced.length > 0,
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: false,
    });

    return {
        result: debounced.length > 0 ? (query.data ?? null) : null,
        isChecking: isDebouncing || query.isFetching,
        error: query.error ? ((query.error as Error).message ?? 'No se pudo validar el documento.') : null,
    };
}
