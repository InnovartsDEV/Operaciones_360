import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useOnlineStatus } from '../../hooks/use-online-status';
import { OfflineEmptyState } from './OfflineEmptyState';

export function OfflineOrSkeleton({ children, message }: { children: ReactNode; message?: string }) {
    const online = useOnlineStatus();
    const queryClient = useQueryClient();

    if (online) return <>{children}</>;

    return (
        <OfflineEmptyState
            message={message ?? 'No hay datos guardados para esta página. Conéctate a internet para cargarla.'}
            onRetry={() => void queryClient.refetchQueries({ type: 'active' })}
        />
    );
}
