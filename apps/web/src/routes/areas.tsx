import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { AreasPage } from '../features/core/areas/pages/AreasPage';

export const Route = createFileRoute('/areas')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'area');
    },
    component: AreasPage,
});
