import { createFileRoute, redirect } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { isBrowserOffline } from '../lib/offline';
import { FormFillPage } from '../features/core/forms/pages/FormFillPage';

export const Route = createFileRoute('/forms_/$formId/fill')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/forms' });
        await requirePermission(context.queryClient, 'formSubmission', 'create');
    },
    component: FormFillPage,
});
