import { createFileRoute } from '@tanstack/react-router';
import { OrganizationRegisterPage } from '../features/pom/customer-portal/pages/OrganizationRegisterPage';

export const Route = createFileRoute('/portal_/registro_/$slug')({
    component: OrganizationRegisterPage,
});
