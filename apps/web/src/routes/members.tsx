import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { MembersPage } from '../features/core/members/pages/MembersPage';

export const Route = createFileRoute('/members')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, ['member', 'invitation']);
    },
    component: MembersPage,
});
