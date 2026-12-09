import { createFileRoute } from '@tanstack/react-router';
import { requireClientSession } from '../lib/route-guards';
import { PortalShell } from '../features/pom/customer-portal/pages/PortalShellPage';

export const Route = createFileRoute('/portal')({
    beforeLoad: async ({ context, location }) => {
        await requireClientSession(context.queryClient, location.href);
    },
    component: PortalShell,
});
