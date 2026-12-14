import { createFileRoute } from '@tanstack/react-router';
import { requireActiveOrganization, requirePermission } from '../lib/route-guards';
import { isSuperAdmin } from '../lib/roles';
import { WorkflowEditorPage } from '../features/pom/workflows/pages/WorkflowEditorPage';

export const Route = createFileRoute('/workflows')({
    beforeLoad: async ({ context }) => {
        const session = await requireActiveOrganization(context.queryClient);
        if (!isSuperAdmin(session.user.role)) {
            await requirePermission(context.queryClient, 'workflow', 'read');
        }
    },
    component: WorkflowEditorPage,
});
