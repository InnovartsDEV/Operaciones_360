import { createFileRoute } from '@tanstack/react-router';
import { requireSuperAdminOrOrgAdmin } from '../lib/route-guards';
import { SystemSettingsPage } from '../features/core/system-settings/pages/SystemSettingsPage';

export const Route = createFileRoute('/system-settings')({
    beforeLoad: async ({ context }) => {
        await requireSuperAdminOrOrgAdmin(context.queryClient);
    },
    component: SystemSettingsPage,
});
