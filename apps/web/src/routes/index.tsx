import { createFileRoute, redirect } from '@tanstack/react-router';
import { sessionQueryOptions } from '../lib/session';
import { externalHomePath } from '../lib/roles';
import { resolveHomePath } from '../lib/organization';

export const Route = createFileRoute('/')({
    beforeLoad: async ({ context }) => {
        const session = await context.queryClient.ensureQueryData(sessionQueryOptions());
        if (!session) throw redirect({ to: '/login' });
        const external = externalHomePath(session.user.role);
        if (external) throw redirect({ to: external });
        const path = await resolveHomePath(context.queryClient, session.session.activeOrganizationId);
        throw redirect({ to: path });
    },
});
