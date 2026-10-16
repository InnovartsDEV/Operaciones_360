import type { QueryClient } from '@tanstack/react-query';
import type { FixedRoute, ScheduledService, ScheduleServicesPage } from '@repo/shared';
import { apiClient } from '../../../lib/api-client';
import { retryTransientErrors } from '../../../lib/retry-policy';
import { schedulingKeys } from './query-keys';
import type { ScheduleWeekDay } from './hooks';

export const schedulingMutationKeys = {
    excludeService: ['route-schedule', 'exclude'] as const,
    cancelService: ['scheduled-services', 'cancel'] as const,
    reassignVehicle: ['route-schedule', 'reassign-vehicle'] as const,
    updatePriority: ['scheduled-services', 'priority'] as const,
    toggleFixedRouteActive: ['fixed-routes', 'toggle-active'] as const,
};

export type ExcludeServiceVariables = {
    weekStartIso: string;
    serviceId: string;
    fixedRouteStopId: string | null;
    date: string;
    reason?: string;
};

export type CancelServiceVariables = { weekStartIso: string; serviceId: string };

export type ReassignVehicleVariables = {
    weekStartIso: string;
    date: string;
    fromVehicleId: string;
    toVehicleId: string;
    reason: string;
};

export type UpdatePriorityVariables = {
    weekStartIso: string;
    serviceId: string;
    priority: ScheduledService['priority'];
};

export type ToggleFixedRouteActiveVariables = { id: string; isActive: boolean };

type PagesSnapshot = Array<[readonly unknown[], ScheduleServicesPage | undefined]>;
type WeekSnapshot = { previous: ScheduleWeekDay[] | undefined; pages: PagesSnapshot };
type PageRowUpdate = (row: ScheduleServicesPage['items'][number]) => ScheduleServicesPage['items'][number] | null;
type FixedRoutesSnapshot = { entries: Array<[readonly unknown[], FixedRoute[] | undefined]> };

function patchPages(queryClient: QueryClient, update: PageRowUpdate): PagesSnapshot {
    const entries = queryClient.getQueriesData<ScheduleServicesPage>({
        queryKey: schedulingKeys.routeScheduleServicesAll(),
    });
    for (const [key, data] of entries) {
        if (!data?.items) continue;
        const items = data.items.flatMap((row) => {
            const next = update(row);
            return next ? [next] : [];
        });
        queryClient.setQueryData<ScheduleServicesPage>(key, {
            ...data,
            items,
            total: Math.max(0, data.total - (data.items.length - items.length)),
        });
    }
    return entries;
}

function patchWeek(
    queryClient: QueryClient,
    weekStartIso: string,
    update: (day: ScheduleWeekDay) => ScheduleWeekDay,
    updateRow: PageRowUpdate,
): WeekSnapshot {
    const key = schedulingKeys.routeScheduleWeek(weekStartIso);
    const previous = queryClient.getQueryData<ScheduleWeekDay[]>(key);
    if (previous) queryClient.setQueryData<ScheduleWeekDay[]>(key, previous.map(update));
    return { previous, pages: patchPages(queryClient, updateRow) };
}

function rollbackWeek(queryClient: QueryClient, weekStartIso: string, snapshot: unknown) {
    const typed = snapshot as WeekSnapshot | undefined;
    if (typed?.previous) {
        queryClient.setQueryData(schedulingKeys.routeScheduleWeek(weekStartIso), typed.previous);
    }
    for (const [key, data] of typed?.pages ?? []) queryClient.setQueryData(key, data);
}

let registered = false;

export function registerSchedulingMutationDefaults(queryClient: QueryClient) {
    if (registered) return;
    registered = true;

    const invalidateWeek = () => queryClient.invalidateQueries({ queryKey: ['route-schedule'] });
    const cancelWeek = async (weekStartIso: string) => {
        await queryClient.cancelQueries({ queryKey: schedulingKeys.routeScheduleWeek(weekStartIso) });
        await queryClient.cancelQueries({ queryKey: schedulingKeys.routeScheduleServicesAll() });
    };

    queryClient.setMutationDefaults(schedulingMutationKeys.excludeService, {
        retry: retryTransientErrors,
        networkMode: 'online',
        mutationFn: (variables: ExcludeServiceVariables) =>
            apiClient.post('/api/route-schedule/exclude', {
                fixedRouteStopId: variables.fixedRouteStopId,
                date: variables.date,
                reason: variables.reason,
            }),
        onMutate: async (variables: ExcludeServiceVariables) => {
            await cancelWeek(variables.weekStartIso);
            return patchWeek(
                queryClient,
                variables.weekStartIso,
                (day) => ({
                    ...day,
                    services: day.services.filter((service) => service.id !== variables.serviceId),
                }),
                (row) => (row.id === variables.serviceId ? null : row),
            );
        },
        onError: (_error, variables: ExcludeServiceVariables, snapshot) =>
            rollbackWeek(queryClient, variables.weekStartIso, snapshot),
        onSettled: invalidateWeek,
    });

    queryClient.setMutationDefaults(schedulingMutationKeys.cancelService, {
        retry: retryTransientErrors,
        networkMode: 'online',
        mutationFn: (variables: CancelServiceVariables) =>
            apiClient.delete(`/api/scheduled-services/${variables.serviceId}`),
        onMutate: async (variables: CancelServiceVariables) => {
            await cancelWeek(variables.weekStartIso);
            return patchWeek(
                queryClient,
                variables.weekStartIso,
                (day) => ({
                    ...day,
                    services: day.services.filter((service) => service.id !== variables.serviceId),
                }),
                (row) => (row.id === variables.serviceId ? null : row),
            );
        },
        onError: (_error, variables: CancelServiceVariables, snapshot) =>
            rollbackWeek(queryClient, variables.weekStartIso, snapshot),
        onSettled: invalidateWeek,
    });

    queryClient.setMutationDefaults(schedulingMutationKeys.reassignVehicle, {
        retry: retryTransientErrors,
        networkMode: 'online',
        mutationFn: (variables: ReassignVehicleVariables) =>
            apiClient.postWithMeta<ScheduledService[]>('/api/route-schedule/reassign-vehicle', {
                date: variables.date,
                fromVehicleId: variables.fromVehicleId,
                toVehicleId: variables.toVehicleId,
                reason: variables.reason,
            }),
        onMutate: async (variables: ReassignVehicleVariables) => {
            await cancelWeek(variables.weekStartIso);
            const vehicles = queryClient.getQueryData<Array<{ id: string; plate: string; name: string | null; vehicleTypeId: string | null }>>(
                schedulingKeys.vehicles(),
            );
            const target = vehicles?.find((vehicle) => vehicle.id === variables.toVehicleId);
            return patchWeek(
                queryClient,
                variables.weekStartIso,
                (day) =>
                    day.date !== variables.date
                        ? day
                        : {
                              ...day,
                              services: day.services.map((service) =>
                                  service.vehicleId === variables.fromVehicleId
                                      ? { ...service, vehicleId: variables.toVehicleId }
                                      : service,
                              ),
                          },
                (row) =>
                    row.serviceDate.slice(0, 10) === variables.date && row.vehicleId === variables.fromVehicleId
                        ? {
                              ...row,
                              vehicleId: variables.toVehicleId,
                              vehiclePlate: target?.plate ?? row.vehiclePlate,
                              vehicleName: target?.name ?? row.vehicleName,
                              vehicleTypeId: target?.vehicleTypeId ?? row.vehicleTypeId,
                          }
                        : row,
            );
        },
        onError: (_error, variables: ReassignVehicleVariables, snapshot) =>
            rollbackWeek(queryClient, variables.weekStartIso, snapshot),
        onSettled: invalidateWeek,
    });

    queryClient.setMutationDefaults(schedulingMutationKeys.updatePriority, {
        retry: retryTransientErrors,
        networkMode: 'online',
        mutationFn: (variables: UpdatePriorityVariables) =>
            apiClient.patch(`/api/scheduled-services/${variables.serviceId}/priority`, {
                priority: variables.priority,
            }),
        onMutate: async (variables: UpdatePriorityVariables) => {
            await cancelWeek(variables.weekStartIso);
            return patchWeek(
                queryClient,
                variables.weekStartIso,
                (day) => ({
                    ...day,
                    services: day.services.map((service) =>
                        service.id === variables.serviceId ? { ...service, priority: variables.priority } : service,
                    ),
                }),
                (row) => (row.id === variables.serviceId ? { ...row, priority: variables.priority } : row),
            );
        },
        onError: (_error, variables: UpdatePriorityVariables, snapshot) =>
            rollbackWeek(queryClient, variables.weekStartIso, snapshot),
        onSettled: invalidateWeek,
    });

    queryClient.setMutationDefaults(schedulingMutationKeys.toggleFixedRouteActive, {
        retry: retryTransientErrors,
        networkMode: 'online',
        mutationFn: (variables: ToggleFixedRouteActiveVariables) =>
            apiClient.patch<FixedRoute>(`/api/fixed-routes/${variables.id}/active`, {
                isActive: variables.isActive,
            }),
        onMutate: async (variables: ToggleFixedRouteActiveVariables): Promise<FixedRoutesSnapshot> => {
            await queryClient.cancelQueries({ queryKey: schedulingKeys.fixedRoutes() });
            const entries = queryClient.getQueriesData<FixedRoute[]>({ queryKey: schedulingKeys.fixedRoutes() });
            for (const [key, data] of entries) {
                if (!Array.isArray(data)) continue;
                queryClient.setQueryData<FixedRoute[]>(
                    key,
                    data.map((route) =>
                        route.id === variables.id ? { ...route, isActive: variables.isActive } : route,
                    ),
                );
            }
            return { entries };
        },
        onError: (_error, _variables, snapshot) => {
            const typed = snapshot as FixedRoutesSnapshot | undefined;
            for (const [key, data] of typed?.entries ?? []) queryClient.setQueryData(key, data);
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: schedulingKeys.fixedRoutes() }),
    });
}
