import { createFileRoute } from '@tanstack/react-router';
import { DriverServiceDetailPage } from '../../../features/tms/driver-portal/pages/DriverServiceDetailPage';

export const Route = createFileRoute('/conductor/servicios/$id')({
    component: DriverServiceDetailPage,
});
