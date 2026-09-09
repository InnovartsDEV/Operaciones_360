import { useQuery } from '@tanstack/react-query';
import type {
    Driver,
    DriverCrewMember,
    FixedRoute,
    PlannedRoute,
    ScheduledService,
    TransportationCompany,
    Vehicle,
    VehicleAssignment,
    VehicleAvailability,
} from '@repo/shared';
import { apiClient } from '@/lib/api-client';
import { STALE } from '@/lib/query-config';
import { schedulingKeys } from './query-keys';

export function useVehicles() {
    return useQuery({
        queryKey: schedulingKeys.vehicles(),
        queryFn: () => apiClient.get<Vehicle[]>('/api/vehicles'),
        staleTime: STALE.operational,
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
        staleTime: STALE.operational,
    });
}

export function useDriverCrewMembers() {
    return useQuery({
        queryKey: schedulingKeys.driverCrewMembers(),
        queryFn: () => apiClient.get<DriverCrewMember[]>('/api/driver-crew-members'),
        staleTime: STALE.operational,
    });
}

export function useTransportationCompanies() {
    return useQuery({
        queryKey: schedulingKeys.transportationCompanies(),
        queryFn: () => apiClient.get<TransportationCompany[]>('/api/transportation-companies'),
        staleTime: STALE.operational,
    });
}

export function useVehicleAssignments() {
    return useQuery({
        queryKey: schedulingKeys.vehicleAssignments(),
        queryFn: () => apiClient.get<VehicleAssignment[]>('/api/vehicle-assignments'),
        staleTime: STALE.operational,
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
};

export function useRouteScheduleWeek(startIso: string) {
    return useQuery({
        queryKey: schedulingKeys.routeScheduleWeek(startIso),
        queryFn: () =>
            apiClient.get<ScheduleWeekDay[]>(`/api/route-schedule/week?start=${startIso}`),
    });
}

export function usePlannedRoute(date: string, vehicleId: string | null, enabled: boolean) {
    return useQuery({
        queryKey: schedulingKeys.plannedRoute(date, vehicleId ?? ''),
        queryFn: () =>
            apiClient.get<PlannedRoute>(
                `/api/route-schedule/planned-stops?date=${date}&vehicleId=${encodeURIComponent(vehicleId!)}`,
            ),
        enabled: enabled && !!vehicleId && !!date,
    });
}

export type VehicleAvailabilityParams = {
    date: string;
    pickupTime?: string;
    durationMinutes?: number;
    estimatedLoad?: number;
};

export function useVehicleAvailability(vehicleId: string, params: VehicleAvailabilityParams) {
    const { date, pickupTime, durationMinutes, estimatedLoad } = params;
    return useQuery({
        queryKey: schedulingKeys.vehicleAvailability(
            vehicleId,
            date,
            pickupTime,
            durationMinutes,
            estimatedLoad,
        ),
        queryFn: () => {
            const qs = [`date=${date}`];
            if (pickupTime) qs.push(`pickupTime=${pickupTime}`);
            if (durationMinutes) qs.push(`durationMinutes=${durationMinutes}`);
            if (estimatedLoad) qs.push(`estimatedLoad=${estimatedLoad}`);
            return apiClient.get<VehicleAvailability>(
                `/api/vehicles/${vehicleId}/availability?${qs.join('&')}`,
            );
        },
        enabled: !!vehicleId && !!date,
    });
}
