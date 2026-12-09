import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { DeliveryProposalsPage } from '../features/yms/delivery-proposals/pages/DeliveryProposalsPage';

export const Route = createFileRoute('/delivery-proposals')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'deliveryProposal', 'read');
    },
    component: DeliveryProposalsPage,
});
