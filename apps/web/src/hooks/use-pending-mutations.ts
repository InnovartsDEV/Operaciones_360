import { useMutationState } from '@tanstack/react-query';

export function usePendingMutationCount() {
    const paused = useMutationState({
        filters: { status: 'pending' },
        select: (mutation) => mutation.state.isPaused,
    });
    return paused.filter(Boolean).length;
}
