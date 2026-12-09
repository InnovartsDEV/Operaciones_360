import { createFileRoute, redirect } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { isBrowserOffline } from '../lib/offline';
import { FormBuilderPage } from '../features/core/forms/pages/FormBuilderPage';

export const Route = createFileRoute('/forms_/$formId/builder')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/forms' });
        await requirePermission(context.queryClient, 'form', 'manageFields');
    },
    component: FormBuilderPage,
});
