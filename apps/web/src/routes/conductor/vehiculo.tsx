import { createFileRoute } from '@tanstack/react-router';
import { DriverVehiclePage } from '../../features/tms/driver-portal/pages/DriverVehiclePage';

export const Route = createFileRoute('/conductor/vehiculo')({
    component: DriverVehiclePage,
});
