import { useQuery } from '@tanstack/react-query';
import type {
    Driver,
    FixedRoute,
    ScheduledService,
    ScheduledWasteRequestService,
    TransportationCompany,
    Vehicle,
    VehicleAssignment,
} from '@repo/shared';
import { apiClient } from '@/lib/api-client';
import { schedulingKeys } from './query-keys';

export function useVehicles() {
    return useQuery({
        queryKey: schedulingKeys.vehicles(),
        queryFn: () => apiClient.get<Vehicle[]>('/api/vehicles'),
    });
}

export function useActiveVehicles() {
    const query = useVehicles();
    return { ...query, data: query.data?.filter((v) => v.isActive) };
}

export function useDrivers() {
    return useQuery({
        queryKey: schedulingKeys.drivers(),
        queryFn: () => apiClient.get<Driver[]>('/api/drivers'),
    });
}

export function useTransportationCompanies() {
    return useQuery({
        queryKey: schedulingKeys.transportationCompanies(),
        queryFn: () => apiClient.get<TransportationCompany[]>('/api/transportation-companies'),
    });
}

export function useVehicleAssignments() {
    return useQuery({
        queryKey: schedulingKeys.vehicleAssignments(),
        queryFn: () => apiClient.get<VehicleAssignment[]>('/api/vehicle-assignments'),
    });
}

export function useFixedRoutes() {
    return useQuery({
        queryKey: schedulingKeys.fixedRoutes(),
        queryFn: () => apiClient.get<FixedRoute[]>('/api/fixed-routes'),
    });
}

/** Active drivers assigned to a vehicle — joins vehicle-assignments with drivers. */
export function useAssignedDrivers(vehicleId: string) {
    const assignments = useVehicleAssignments();
    const drivers = useDrivers();
    const driverById = new Map((drivers.data ?? []).map((d) => [d.id, d]));
    const assignedDrivers = (assignments.data ?? [])
        .filter((a) => a.vehicleId === vehicleId && a.isActive)
        .map((a) => driverById.get(a.driverId))
        .filter((d): d is Driver => !!d);
    return { assignedDrivers, isPending: assignments.isPending || drivers.isPending };
}

export type ScheduleWeekDay = {
    date: string;
    services: ScheduledService[];
    exclusiveServices: ScheduledWasteRequestService[];
};

export function useRouteScheduleWeek(startIso: string) {
    return useQuery({
        queryKey: schedulingKeys.routeScheduleWeek(startIso),
        queryFn: () =>
            apiClient.get<ScheduleWeekDay[]>(`/api/route-schedule/week?start=${startIso}`),
    });
}
