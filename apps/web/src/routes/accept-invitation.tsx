import { createFileRoute } from '@tanstack/react-router';
import { AcceptInvitationPage, type AcceptInvitationSearch } from '../features/core/auth/pages/AcceptInvitationPage';

export const Route = createFileRoute('/accept-invitation')({
    validateSearch: (search: Record<string, unknown>): AcceptInvitationSearch => ({
        id: typeof search.id === 'string' ? search.id : undefined,
    }),
    component: AcceptInvitationPage,
});
