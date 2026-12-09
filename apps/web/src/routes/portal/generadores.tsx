import { createFileRoute } from '@tanstack/react-router';
import { PortalGeneratorsPage } from '../../features/waste/generators/pages/PortalGeneratorsPage';

export const Route = createFileRoute('/portal/generadores')({
    component: PortalGeneratorsPage,
});
