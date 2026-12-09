import { createFileRoute } from '@tanstack/react-router';
import { PortalGeneratorsPage } from '../../features/pom/customer-portal/pages/PortalGeneratorsPage';

export const Route = createFileRoute('/portal/generadores')({
    component: PortalGeneratorsPage,
});
