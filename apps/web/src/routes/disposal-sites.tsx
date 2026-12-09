import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { DisposalSitesPage } from '../features/tms/disposal-sites/pages/DisposalSitesPage';

export const Route = createFileRoute('/disposal-sites')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'disposalSite');
    },
    component: DisposalSitesPage,
});
