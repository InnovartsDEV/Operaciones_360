import { createFileRoute, redirect } from '@tanstack/react-router';
import { isBrowserOffline } from '../lib/offline';
import { requirePermission } from '../lib/route-guards';
import { EditFixedRoutePage } from '../features/tms/route-templates/pages/EditFixedRoutePage';

export const Route = createFileRoute('/fixed-routes_/$fixedRouteId/edit')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/fixed-routes' });
        await requirePermission(context.queryClient, 'fixedRoute', 'update');
    },
    component: EditFixedRoutePage,
});
