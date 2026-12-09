import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { FormsPage } from '../features/core/forms/pages/FormsPage';

export const Route = createFileRoute('/forms')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, ['form', 'formSubmission']);
    },
    component: FormsPage,
});
