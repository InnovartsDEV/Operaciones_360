import { createFileRoute } from '@tanstack/react-router';
import { DriverNotificationsPage } from '../../features/tms/driver-portal/pages/DriverNotificationsPage';

export const Route = createFileRoute('/conductor/notificaciones')({
    component: DriverNotificationsPage,
});
