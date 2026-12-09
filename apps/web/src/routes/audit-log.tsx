import { createFileRoute } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { AuditLogPage } from '../features/core/audit-log/pages/AuditLogPage';

export const Route = createFileRoute('/audit-log')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'auditLog', 'read');
    },
    component: AuditLogPage,
});
