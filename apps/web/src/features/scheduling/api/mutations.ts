import type { QueryClient } from '@tanstack/react-query';
import type { FixedRoute, ScheduledService } from '@repo/shared';
import { apiClient } from '../../../lib/api-client';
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

type WeekSnapshot = { previous: ScheduleWeekDay[] | undefined };
type FixedRoutesSnapshot = { entries: Array<[readonly unknown[], FixedRoute[] | undefined]> };

function patchWeek(
    queryClient: QueryClient,
    weekStartIso: string,
    update: (day: ScheduleWeekDay) => ScheduleWeekDay,
): WeekSnapshot {
    const key = schedulingKeys.routeScheduleWeek(weekStartIso);
    const previous = queryClient.getQueryData<ScheduleWeekDay[]>(key);
    if (previous) queryClient.setQueryData<ScheduleWeekDay[]>(key, previous.map(update));
    return { previous };
}

function rollbackWeek(queryClient: QueryClient, weekStartIso: string, snapshot: unknown) {
    const typed = snapshot as WeekSnapshot | undefined;
    if (typed?.previous) {
        queryClient.setQueryData(schedulingKeys.routeScheduleWeek(weekStartIso), typed.previous);
    }
}

let registered = false;

export function registerSchedulingMutationDefaults(queryClient: QueryClient) {
    if (registered) return;
    registered = true;

    const invalidateWeek = () => queryClient.invalidateQueries({ queryKey: ['route-schedule'] });
    const cancelWeek = (weekStartIso: string) =>
        queryClient.cancelQueries({ queryKey: schedulingKeys.routeScheduleWeek(weekStartIso) });

    queryClient.setMutationDefaults(schedulingMutationKeys.excludeService, {
        retry: 3,
        networkMode: 'online',
        mutationFn: (variables: ExcludeServiceVariables) =>
            apiClient.post('/api/route-schedule/exclude', {
                fixedRouteStopId: variables.fixedRouteStopId,
                date: variables.date,
                reason: variables.reason,
            }),
        onMutate: async (variables: ExcludeServiceVariables) => {
            await cancelWeek(variables.weekStartIso);
            return patchWeek(queryClient, variables.weekStartIso, (day) => ({
                ...day,
                services: day.services.filter((service) => service.id !== variables.serviceId),
            }));
        },
        onError: (_error, variables: ExcludeServiceVariables, snapshot) =>
            rollbackWeek(queryClient, variables.weekStartIso, snapshot),
        onSettled: invalidateWeek,
    });

    queryClient.setMutationDefaults(schedulingMutationKeys.cancelService, {
        retry: 3,
        networkMode: 'online',
        mutationFn: (variables: CancelServiceVariables) =>
            apiClient.delete(`/api/scheduled-services/${variables.serviceId}`),
        onMutate: async (variables: CancelServiceVariables) => {
            await cancelWeek(variables.weekStartIso);
            return patchWeek(queryClient, variables.weekStartIso, (day) => ({
                ...day,
                services: day.services.filter((service) => service.id !== variables.serviceId),
            }));
        },
        onError: (_error, variables: CancelServiceVariables, snapshot) =>
            rollbackWeek(queryClient, variables.weekStartIso, snapshot),
        onSettled: invalidateWeek,
    });

    queryClient.setMutationDefaults(schedulingMutationKeys.reassignVehicle, {
        retry: 3,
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
            return patchWeek(queryClient, variables.weekStartIso, (day) =>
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
            );
        },
        onError: (_error, variables: ReassignVehicleVariables, snapshot) =>
            rollbackWeek(queryClient, variables.weekStartIso, snapshot),
        onSettled: invalidateWeek,
    });

    queryClient.setMutationDefaults(schedulingMutationKeys.updatePriority, {
        retry: 3,
        networkMode: 'online',
        mutationFn: (variables: UpdatePriorityVariables) =>
            apiClient.patch(`/api/scheduled-services/${variables.serviceId}/priority`, {
                priority: variables.priority,
            }),
        onMutate: async (variables: UpdatePriorityVariables) => {
            await cancelWeek(variables.weekStartIso);
            return patchWeek(queryClient, variables.weekStartIso, (day) => ({
                ...day,
                services: day.services.map((service) =>
                    service.id === variables.serviceId ? { ...service, priority: variables.priority } : service,
                ),
            }));
        },
        onError: (_error, variables: UpdatePriorityVariables, snapshot) =>
            rollbackWeek(queryClient, variables.weekStartIso, snapshot),
        onSettled: invalidateWeek,
    });

    queryClient.setMutationDefaults(schedulingMutationKeys.toggleFixedRouteActive, {
        retry: 3,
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
