import { createFileRoute, redirect } from '@tanstack/react-router';
import { sessionQueryOptions } from '../lib/session';
import { externalHomePath } from '../lib/roles';

export const Route = createFileRoute('/')({
    beforeLoad: async ({ context }) => {
        const session = await context.queryClient.ensureQueryData(sessionQueryOptions());
        if (!session) throw redirect({ to: '/login' });
        throw redirect({ to: externalHomePath(session.user.role) ?? '/organizations' });
    },
});
