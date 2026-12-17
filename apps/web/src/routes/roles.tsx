import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { RolesPage } from '../features/core/roles/pages/RolesPage';

export const Route = createFileRoute('/roles')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'role', 'read');
    },
    component: RolesPage,
});
