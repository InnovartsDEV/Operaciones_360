import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { ScalesPage, type ScalesSearch } from '../features/yms/scales/pages/ScalesPage';

export const Route = createFileRoute('/scales')({
    validateSearch: (search: Record<string, unknown>): ScalesSearch => ({
        tab: search.tab === 'scales' ? 'scales' : search.tab === 'weighing' ? 'weighing' : undefined,
    }),
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, ['scale', 'weighing']);
    },
    component: ScalesPage,
});
