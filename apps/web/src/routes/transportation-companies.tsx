import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { TransportationCompaniesPage } from '../features/tms/fleet/pages/TransportationCompaniesPage';

export const Route = createFileRoute('/transportation-companies')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'transportationCompany');
    },
    component: TransportationCompaniesPage,
});
