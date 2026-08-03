import { redirect } from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import { sessionQueryOptions } from './session';

export async function requireSession(queryClient: QueryClient) {
    const session = await queryClient.ensureQueryData(sessionQueryOptions());
    if (!session) {
        throw redirect({ to: '/login' });
    }
    return session;
}

export async function requireActiveOrganization(queryClient: QueryClient) {
    const session = await requireSession(queryClient);
    if (!session.session.activeOrganizationId) {
        throw redirect({ to: '/organizations' });
    }
    return session;
}
