import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { ZonesPage } from '../features/core/zones/pages/ZonesPage';

export const Route = createFileRoute('/zones')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'zone');
    },
    component: ZonesPage,
});
