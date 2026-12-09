import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { ParametersPage } from '../features/core/parameters/pages/ParametersPage';

export const Route = createFileRoute('/parameters')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, ['parameter', 'parameterType']);
    },
    component: ParametersPage,
});
