import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { OrganizationSettingsPage } from '../features/core/organization-settings/pages/OrganizationSettingsPage';

export const Route = createFileRoute('/organization-settings')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'organizationSettings');
    },
    component: OrganizationSettingsPage,
});
