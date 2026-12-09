import { createFileRoute } from '@tanstack/react-router';
import { PortalNewRequestPage } from '../../features/pom/customer-portal/pages/PortalNewRequestPage';

export const Route = createFileRoute('/portal/solicitudes/nueva')({
    validateSearch: (search: Record<string, unknown>): { org?: string } =>
        typeof search.org === 'string' && search.org ? { org: search.org } : {},
    component: PortalNewRequestPage,
});
