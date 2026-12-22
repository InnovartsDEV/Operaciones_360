import { useQueryClient } from '@tanstack/react-query';
import { authClient } from '../../lib/auth-client';
import { deliveryProposalsQueryKey } from '../../lib/delivery-proposal-review';
import { useSseStream } from '../../hooks/use-sse-stream';

export function DeliveryProposalsStream({ enabled }: { enabled: boolean }) {
    const queryClient = useQueryClient();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;

    const invalidate = () => {
        void queryClient.invalidateQueries({ queryKey: deliveryProposalsQueryKey });
    };

    useSseStream(
        enabled && organizationId ? '/api/delivery-proposals/stream' : null,
        organizationId,
        {
            onEvent: invalidate,
            onOpen: (reconnected) => {
                if (reconnected) invalidate();
            },
        },
    );

    return null;
}
