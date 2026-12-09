import { createFileRoute, redirect } from '@tanstack/react-router';
import { sessionQueryOptions } from '../lib/session';
import { SecurityPage } from '../features/core/security/pages/SecurityPage';

export const Route = createFileRoute('/settings/security')({
    beforeLoad: async ({ context }) => {
        const session = await context.queryClient.ensureQueryData(sessionQueryOptions());
        if (!session) {
            throw redirect({ to: '/login' });
        }
    },
    component: SecurityPage,
});
