import { createFileRoute } from '@tanstack/react-router';
import { requireStaffSession } from '../lib/route-guards';
import { OrganizationsPage } from '../features/core/organizations/pages/OrganizationsPage';

export const Route = createFileRoute('/organizations')({
    beforeLoad: async ({ context }) => {
        await requireStaffSession(context.queryClient);
    },
    component: OrganizationsPage,
});
