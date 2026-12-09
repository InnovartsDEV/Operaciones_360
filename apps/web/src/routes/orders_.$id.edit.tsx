import { createFileRoute, redirect } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { isBrowserOffline } from '../lib/offline';
import { EditWasteRequestPage } from '../features/pom/orders/pages/EditWasteRequestPage';

export const Route = createFileRoute('/orders_/$id/edit')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/orders' });
        await requirePermission(context.queryClient, 'wasteRequest', 'update');
    },
    component: EditWasteRequestPage,
});
