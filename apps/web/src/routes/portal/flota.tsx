import { createFileRoute } from '@tanstack/react-router';
import { PortalFleetPage } from '../../features/pom/customer-portal/pages/PortalFleetPage';

export const Route = createFileRoute('/portal/flota')({
    component: PortalFleetPage,
});
