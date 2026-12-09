import { createFileRoute } from '@tanstack/react-router';
import { DriverProfilePage } from '../../features/tms/driver-portal/pages/DriverProfilePage';

export const Route = createFileRoute('/conductor/perfil')({
    component: DriverProfilePage,
});
