import { createFileRoute } from '@tanstack/react-router';
import { DriverRouteDetailPage } from '../../../features/tms/driver-portal/pages/DriverRouteDetailPage';

export const Route = createFileRoute('/conductor/rutas/$id')({
    component: DriverRouteDetailPage,
});
