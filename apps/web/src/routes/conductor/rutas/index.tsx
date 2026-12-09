import { createFileRoute } from '@tanstack/react-router';
import { DriverRoutesPage } from '../../../features/tms/driver-portal/pages/DriverRoutesPage';

export const Route = createFileRoute('/conductor/rutas/')({
    component: DriverRoutesPage,
});
