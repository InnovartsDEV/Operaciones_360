import { createFileRoute, redirect } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { prefetchWasteRequestCatalogs } from '../lib/waste-request-catalogs';
import { isBrowserOffline } from '../lib/offline';
import { NewWasteRequestPage } from '../features/pom/orders/pages/NewWasteRequestPage';

export const Route = createFileRoute('/orders_/new')({
    beforeLoad: async ({ context }) => {

        if (isBrowserOffline()) throw redirect({ to: '/orders' });
        await requirePermission(context.queryClient, 'wasteRequest', 'create');
    },
    loader: ({ context }) => prefetchWasteRequestCatalogs(context.queryClient),
    component: NewWasteRequestPage,
});
