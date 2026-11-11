import { useEffect, useRef } from 'react';
import { useMutationState } from '@tanstack/react-query';
import { toast } from 'sonner';
import { isOfflineError } from '../lib/api-client';

function isWaitingForNetwork(state: { status: string; isPaused: boolean; failureReason: unknown }) {
    return state.status === 'pending' && (state.isPaused || isOfflineError(state.failureReason));
}

export function usePendingMutationCount() {
    const paused = useMutationState({
        filters: { status: 'pending' },
        select: (mutation) => isWaitingForNetwork(mutation.state),
    });
    return paused.filter(Boolean).length;
}

export function usePendingMutationSync() {
    const mutations = useMutationState({
        select: (mutation) => ({
            id: mutation.mutationId,
            status: mutation.state.status,
            isPaused: isWaitingForNetwork(mutation.state),
        }),
    });
    const queuedIds = useRef(new Set<number>());

    useEffect(() => {
        let synced = 0;
        let failed = 0;
        for (const mutation of mutations) {
            if (mutation.status === 'pending') {
                if (mutation.isPaused) queuedIds.current.add(mutation.id);
                continue;
            }
            if (!queuedIds.current.has(mutation.id)) continue;
            queuedIds.current.delete(mutation.id);
            if (mutation.status === 'success') synced += 1;
            else if (mutation.status === 'error') failed += 1;
        }
        if (synced > 0) {
            toast.success(
                synced === 1 ? '1 cambio sincronizado.' : `${synced} cambios sincronizados.`,
            );
        }
        if (failed > 0) {
            toast.error(
                failed === 1
                    ? 'Un cambio pendiente no se pudo sincronizar.'
                    : `${failed} cambios pendientes no se pudieron sincronizar.`,
            );
        }
    }, [mutations]);
}
