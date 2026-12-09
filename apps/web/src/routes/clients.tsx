import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { ClientsPage } from '../features/tms/clients/pages/ClientsPage';

export const Route = createFileRoute('/clients')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'client');
    },
    component: ClientsPage,
});
