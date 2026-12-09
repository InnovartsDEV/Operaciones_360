import { createFileRoute } from '@tanstack/react-router';
import { DriverHistoryPage } from '../../features/tms/driver-portal/pages/DriverHistoryPage';

export const Route = createFileRoute('/conductor/historial')({
    component: DriverHistoryPage,
});
