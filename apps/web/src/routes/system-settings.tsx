import { createFileRoute } from '@tanstack/react-router';
import { requireSuperAdmin } from '../lib/route-guards';
import { SystemSettingsPage } from '../features/core/system-settings/pages/SystemSettingsPage';

export const Route = createFileRoute('/system-settings')({
    beforeLoad: async ({ context }) => {
        await requireSuperAdmin(context.queryClient);
    },
    component: SystemSettingsPage,
});
