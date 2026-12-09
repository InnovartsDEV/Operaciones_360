import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { FixedRoutesPage } from '../features/tms/route-templates/pages/FixedRoutesPage';

export const Route = createFileRoute('/fixed-routes')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'fixedRoute');
    },
    component: FixedRoutesPage,
});
