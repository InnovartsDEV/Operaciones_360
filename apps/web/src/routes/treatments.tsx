import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { TreatmentsPage } from '../features/waste/treatments/pages/TreatmentsPage';

export const Route = createFileRoute('/treatments')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'treatment');
    },
    component: TreatmentsPage,
});
