import { createFileRoute } from '@tanstack/react-router';
import { ClientRegisterForm } from '../components/portal/ClientRegisterForm';

export const Route = createFileRoute('/portal_/registro')({
    component: () => <ClientRegisterForm />,
});
