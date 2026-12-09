import { createFileRoute } from '@tanstack/react-router';
import { PortalServicesPage } from '../../features/pom/customer-portal/pages/PortalServicesPage';

export const Route = createFileRoute('/portal/servicios/')({
    component: PortalServicesPage,
});
