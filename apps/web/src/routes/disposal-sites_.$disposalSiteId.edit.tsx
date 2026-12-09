import { createFileRoute, redirect } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { isBrowserOffline } from '../lib/offline';
import { EditDisposalSitePage } from '../features/tms/disposal-sites/pages/EditDisposalSitePage';

export const Route = createFileRoute('/disposal-sites_/$disposalSiteId/edit')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/disposal-sites' });
        await requirePermission(context.queryClient, 'disposalSite', 'update');
    },
    component: EditDisposalSitePage,
});
