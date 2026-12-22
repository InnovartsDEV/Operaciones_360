import { useQueryClient } from '@tanstack/react-query';
import { portalServiceKeys } from '../lib/portal-services';
import { useSseStream } from '../../../../hooks/use-sse-stream';

export function PortalNotificationsStream() {
    const queryClient = useQueryClient();

    const invalidate = () => {
        void queryClient.invalidateQueries({ queryKey: portalServiceKeys.notifications });
        void queryClient.invalidateQueries({ queryKey: ['client-deliveries'] });
        void queryClient.invalidateQueries({ queryKey: ['client-portal-services'] });
    };

    useSseStream('/api/customer-portal/notifications/stream', 'client-portal', {
        onEvent: invalidate,
        onOpen: (reconnected) => {
            if (reconnected) invalidate();
        },
    });

    return null;
}
