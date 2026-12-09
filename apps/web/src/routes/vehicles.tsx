import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { VehiclesPage } from '../features/tms/fleet/pages/VehiclesPage';

export const Route = createFileRoute('/vehicles')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'vehicle');
    },
    component: VehiclesPage,
});
