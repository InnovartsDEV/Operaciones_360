import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { SidebarLayout, UserPreferences } from '@repo/shared';
import { apiClient } from './api-client';
import { writeStorage } from './sidebar-layout';

export const userPreferencesQueryKey = ['user-preferences'] as const;

export function useUserPreferences() {
    return useQuery({
        queryKey: userPreferencesQueryKey,
        queryFn: () => apiClient.get<UserPreferences>('/api/me/preferences'),
        staleTime: Infinity,
    });
}

const SAVE_DEBOUNCE_MS = 500;

export function usePersistedSidebarLayout(
    userId: string,
    seed: () => SidebarLayout,
): { layout: SidebarLayout; save: (next: SidebarLayout) => void } {
    const queryClient = useQueryClient();
    const { data } = useUserPreferences();
    const [layout, setLayout] = useState<SidebarLayout>(seed);
    const hydrated = useRef(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const mutation = useMutation({
        mutationFn: (next: SidebarLayout) =>
            apiClient.put<UserPreferences>('/api/me/preferences', { sidebarLayout: next }),
        onSuccess: (result) => queryClient.setQueryData(userPreferencesQueryKey, result),
        onError: () => toast.error('No se pudo guardar la personalización del menú.'),
    });
    const mutate = mutation.mutate;

    useEffect(() => {
        if (hydrated.current || data === undefined) return;
        hydrated.current = true;
        if (data.sidebarLayout) {
            setLayout(data.sidebarLayout);
            writeStorage(userId, data.sidebarLayout);
        }
    }, [data, userId]);

    useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

    const save = useCallback(
        (next: SidebarLayout) => {
            hydrated.current = true;
            setLayout(next);
            writeStorage(userId, next);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => mutate(next), SAVE_DEBOUNCE_MS);
        },
        [userId, mutate],
    );

    return { layout, save };
}
