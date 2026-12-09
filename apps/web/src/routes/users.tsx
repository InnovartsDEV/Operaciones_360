import { createFileRoute } from '@tanstack/react-router';
import { requireSuperAdmin } from '../lib/route-guards';
import { UsersPage } from '../features/core/users/pages/UsersPage';

export const Route = createFileRoute('/users')({
    beforeLoad: async ({ context }) => {
        await requireSuperAdmin(context.queryClient);
    },
    component: UsersPage,
});
