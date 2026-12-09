import { createFileRoute, redirect } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { isBrowserOffline } from '../lib/offline';
import { NewDisposalSitePage } from '../features/tms/disposal-sites/pages/NewDisposalSitePage';

export const Route = createFileRoute('/disposal-sites_/new')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/disposal-sites' });
        await requirePermission(context.queryClient, 'disposalSite', 'create');
    },
    component: NewDisposalSitePage,
});
