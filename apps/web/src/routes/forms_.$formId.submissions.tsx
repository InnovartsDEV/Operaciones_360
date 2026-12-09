import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { FormSubmissionsPage } from '../features/core/forms/pages/FormSubmissionsPage';

export const Route = createFileRoute('/forms_/$formId/submissions')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'formSubmission', 'read');
    },
    component: FormSubmissionsPage,
});
