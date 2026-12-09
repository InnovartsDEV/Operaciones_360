import { createFileRoute } from '@tanstack/react-router';
import { ClientRegisterForm } from '../features/pom/customer-portal/components/ClientRegisterForm';

export const Route = createFileRoute('/portal_/registro')({
    component: () => <ClientRegisterForm />,
});
