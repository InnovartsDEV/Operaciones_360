import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { NotificationsPage, type NotificationsSearch } from '../features/core/notifications/pages/NotificationsPage';

export const Route = createFileRoute('/notifications')({
    validateSearch: (search: Record<string, unknown>): NotificationsSearch => ({
        clientId: typeof search.clientId === 'string' ? search.clientId : undefined,
    }),
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'notification', 'read');
    },
    component: NotificationsPage,
});
