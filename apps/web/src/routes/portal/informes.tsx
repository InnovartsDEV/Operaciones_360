import { createFileRoute } from '@tanstack/react-router';
import { ReportsPage } from '../../features/pom/customer-portal/pages/ReportsPage';

export const Route = createFileRoute('/portal/informes')({
    component: ReportsPage,
});
