import { createFileRoute } from '@tanstack/react-router';
import { PortalServiceDetailPage } from '../../features/pom/customer-portal/pages/PortalServiceDetailPage';

export const Route = createFileRoute('/portal/servicios/$serviceId')({
    component: PortalServiceDetailPage,
});
