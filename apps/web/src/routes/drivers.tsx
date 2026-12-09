import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { DriversPage } from '../features/tms/fleet/pages/DriversPage';

export const Route = createFileRoute('/drivers')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'driver');
    },
    component: DriversPage,
});
