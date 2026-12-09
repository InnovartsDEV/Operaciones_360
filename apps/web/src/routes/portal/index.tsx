import { createFileRoute } from '@tanstack/react-router';
import { PortalListPage } from '../../features/pom/customer-portal/pages/PortalListPage';

export const Route = createFileRoute('/portal/')({
    component: PortalListPage,
});
