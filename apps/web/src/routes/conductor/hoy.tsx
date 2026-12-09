import { createFileRoute } from '@tanstack/react-router';
import { DriverTodayPage } from '../../features/tms/driver-portal/pages/DriverTodayPage';

export const Route = createFileRoute('/conductor/hoy')({
    component: DriverTodayPage,
});
