import { createFileRoute } from '@tanstack/react-router';
import { PortalWeighingPage } from '../../features/pom/customer-portal/pages/PortalWeighingPage';

export const Route = createFileRoute('/portal/pesajes/$tripId')({
    component: PortalWeighingPage,
});
