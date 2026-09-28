import { createFileRoute, redirect } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';

export const Route = createFileRoute('/weighing')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'weighing');
        throw redirect({ to: '/scales', search: { tab: 'weighing' } });
    },
    component: () => null,
});
