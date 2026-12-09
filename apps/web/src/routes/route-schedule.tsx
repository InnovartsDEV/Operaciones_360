import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { RouteSchedulePage } from '../features/tms/schedule/pages/RouteSchedulePage';

export const Route = createFileRoute('/route-schedule')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'fixedRoute', 'read');
    },
    component: RouteSchedulePage,
});
