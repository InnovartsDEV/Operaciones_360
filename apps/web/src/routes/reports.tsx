import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { ReportsPage } from '../features/pom/orders/pages/ReportsPage';

export const Route = createFileRoute('/reports')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'reports', 'read');
    },
    component: ReportsPage,
});
