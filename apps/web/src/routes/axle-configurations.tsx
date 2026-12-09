import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { AxleConfigurationsPage } from '../features/tms/axle-configurations/pages/AxleConfigurationsPage';

export const Route = createFileRoute('/axle-configurations')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'axleConfiguration');
    },
    component: AxleConfigurationsPage,
});
