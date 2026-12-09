import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { ItemsPage } from '../features/tms/items/pages/ItemsPage';

export const Route = createFileRoute('/items')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'wasteType');
    },
    component: ItemsPage,
});
