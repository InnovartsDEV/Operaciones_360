import { createFileRoute } from '@tanstack/react-router';
import { DriverSupportPage } from '../../features/tms/driver-portal/pages/DriverSupportPage';

export const Route = createFileRoute('/conductor/soporte')({
    component: DriverSupportPage,
});
