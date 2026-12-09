import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { WasteRequestsPage, type WasteRequestsSearch } from '../features/pom/orders/pages/WasteRequestsPage';

export const Route = createFileRoute('/orders')({
    validateSearch: (search: Record<string, unknown>): WasteRequestsSearch => ({
        solicitud:
            typeof search.solicitud === 'string' && search.solicitud.trim() ? search.solicitud : undefined,
        cotizar: search.cotizar === true || search.cotizar === 'true' ? true : undefined,
    }),
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'wasteRequest');
    },
    component: WasteRequestsPage,
});
