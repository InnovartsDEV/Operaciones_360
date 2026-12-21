import type { QueryClient } from '@tanstack/react-query';
import { DEFAULT_DRIVER_APP_CHECKLIST } from '@repo/shared';
import type {
    DriverDisposal,
    DriverProfile,
    DriverRouteDeparture,
    DriverRouteDetail,
    DriverRouteSummary,
    DriverServiceDetail,
    DriverServiceItem,
    DriverVehicleDepartureStatus,
    StartRoute,
} from '@repo/shared';
import { ApiError, apiClient, isOfflineError } from '../../../../lib/api-client';
import { retryTransientErrors } from '../../../../lib/retry-policy';
import { driverMutationKeys, driverPortalKeys, isDriverMutationKey } from './driver-portal-keys';
import { addDriverFailedAction, driverFailedActionsKey } from '../../../../lib/driver-failed-actions';

type ServiceStatus = DriverServiceItem['status'];

type DriverActionBase = { occurredAt: string; label: string; fromFailedList?: boolean };

export type AdvanceServiceVariables = DriverActionBase & { serviceId: string; from: ServiceStatus };

export type RecordCollectionVariables = DriverActionBase & {
    serviceId: string;
    photos: File[];
    manifestNumber: string;
    receivedByName: string;
    receivedByDocument: string;
    signature: File | null;
    discharges: { wasteTypeId: string; quantity: number; measurementUnitId: string }[];
};

export type StartRouteVariables = DriverActionBase & {
    routeId: string;
    input: Omit<StartRoute, 'occurredAt'>;
    serviceIds: string[];
    vehiclePlate: string | null;
};

export type VehicleDepartureVariables = DriverActionBase & {
    vehicleId: string;
    lat: number | null;
    lng: number | null;
    checklist: Record<string, boolean>;
};

export type ConfirmUnloadVariables = DriverActionBase & {
    tripId: string;
    lat: number | null;
    lng: number | null;
};

function fullChecklistFor(queryClient: QueryClient): Record<string, boolean> {
    const profile = queryClient.getQueryData<DriverProfile>(driverPortalKeys.profile());
    const items = profile?.organization.driverApp?.checklist ?? DEFAULT_DRIVER_APP_CHECKLIST;
    return Object.fromEntries(items.map((item) => [item.key, true]));
}

export const NEXT_SERVICE_STATUS: Partial<Record<ServiceStatus, ServiceStatus>> = {
    PROGRAMADO: 'CONFIRMADO',
    CONFIRMADO: 'EN_RUTA',
    EN_RUTA: 'RECOLECTANDO',
};

const STATUS_RANK: Record<ServiceStatus, number> = {
    PROGRAMADO: 0,
    CONFIRMADO: 1,
    EN_RUTA: 2,
    RECOLECTANDO: 3,
    PENDIENTE_INGRESO: 4,
    EJECUTADO: 5,
    CANCELADO: -1,
};

const STATUS_TIMESTAMP: Partial<Record<ServiceStatus, keyof DriverServiceItem>> = {
    CONFIRMADO: 'confirmedAt',
    EN_RUTA: 'startedAt',
    RECOLECTANDO: 'arrivedAt',
};

function isRejectedByServer(error: unknown) {
    return (
        error instanceof ApiError &&
        !error.offline &&
        error.statusCode >= 400 &&
        error.statusCode < 500 &&
        error.statusCode !== 401 &&
        error.statusCode !== 403
    );
}

async function orAlreadyApplied<T>(run: () => Promise<T>, check: () => Promise<T | null>): Promise<T> {
    try {
        return await run();
    } catch (error) {
        if (!isRejectedByServer(error)) throw error;
        const applied = await check().catch(() => null);
        if (applied !== null) return applied;
        throw error;
    }
}

function isSessionExpired(error: unknown) {
    return error instanceof ApiError && error.statusCode === 401;
}

function retryDriverAction(failureCount: number, error: unknown) {
    return isOfflineError(error) || isSessionExpired(error) || retryTransientErrors(failureCount, error);
}

function patchServices(
    queryClient: QueryClient,
    serviceIds: string[],
    patch: (service: DriverServiceItem) => Partial<DriverServiceDetail>,
) {
    const ids = new Set(serviceIds);
    for (const id of ids) {
        queryClient.setQueryData<DriverServiceDetail>(driverPortalKeys.service(id), (current) =>
            current ? { ...current, ...patch(current) } : current,
        );
    }
    queryClient.setQueryData<DriverServiceItem[]>(driverPortalKeys.today(), (list) =>
        list?.map((service) => (ids.has(service.id) ? { ...service, ...patch(service) } : service)),
    );
}

function markVehicleDeparted(queryClient: QueryClient) {
    queryClient.setQueriesData<unknown>({ queryKey: driverPortalKeys.services() }, (current: unknown) =>
        current && typeof current === 'object' && !Array.isArray(current) && 'vehicleDeparted' in current
            ? { ...current, vehicleDeparted: true }
            : current,
    );
}

export function registerDriverMutationDefaults(queryClient: QueryClient) {
    const cancelDriverQueries = () => queryClient.cancelQueries({ queryKey: driverPortalKeys.all });

    const refreshWhenIdle = async () => {
        if (queryClient.isMutating({ mutationKey: driverMutationKeys.all }) <= 1) {
            await queryClient.invalidateQueries({ queryKey: driverPortalKeys.all });
        }
    };

    const shared = {
        networkMode: 'online' as const,
        scope: { id: 'driver-portal' },
        retry: retryDriverAction,
        onSettled: refreshWhenIdle,
    };

    queryClient.setMutationDefaults(driverMutationKeys.advance, {
        ...shared,
        mutationFn: (variables: AdvanceServiceVariables) =>
            orAlreadyApplied<DriverServiceItem>(
                () =>
                    apiClient.post<DriverServiceItem>(`/api/driver-portal/services/${variables.serviceId}/advance`, {
                        from: variables.from,
                        occurredAt: variables.occurredAt,
                    }),
                async () => {
                    const target = NEXT_SERVICE_STATUS[variables.from];
                    const service = await apiClient.get<DriverServiceDetail>(
                        `/api/driver-portal/services/${variables.serviceId}`,
                    );
                    if (!target || service.status === 'CANCELADO') return null;
                    return STATUS_RANK[service.status] >= STATUS_RANK[target] ? service : null;
                },
            ),
        onMutate: async (variables: AdvanceServiceVariables) => {
            const target = NEXT_SERVICE_STATUS[variables.from];
            if (!target) return;
            await cancelDriverQueries();
            const timestamp = STATUS_TIMESTAMP[target];
            patchServices(queryClient, [variables.serviceId], () => ({
                status: target,
                ...(timestamp ? { [timestamp]: variables.occurredAt } : {}),
            }));
        },
    });

    queryClient.setMutationDefaults(driverMutationKeys.collection, {
        ...shared,
        mutationFn: (variables: RecordCollectionVariables) =>
            orAlreadyApplied<DriverServiceDetail>(
                () => {
                    const formData = new FormData();
                    variables.photos.forEach((photo) => formData.append('photos', photo));
                    formData.append('manifestNumber', variables.manifestNumber ?? '');
                    formData.append('receivedByName', variables.receivedByName ?? '');
                    formData.append('receivedByDocument', variables.receivedByDocument ?? '');
                    if (variables.signature) formData.append('signature', variables.signature);
                    formData.append('discharges', JSON.stringify(variables.discharges));
                    formData.append('occurredAt', variables.occurredAt);
                    return apiClient.postForm<DriverServiceDetail>(
                        `/api/driver-portal/services/${variables.serviceId}/collection`,
                        formData,
                    );
                },
                async () => {
                    const service = await apiClient.get<DriverServiceDetail>(
                        `/api/driver-portal/services/${variables.serviceId}`,
                    );
                    const done = service.status === 'PENDIENTE_INGRESO' || service.status === 'EJECUTADO';
                    return done && service.collection ? service : null;
                },
            ),
        onMutate: async (variables: RecordCollectionVariables) => {
            await cancelDriverQueries();
            const modules = queryClient.getQueryData<DriverProfile>(driverPortalKeys.profile())?.organization.modules;
            const weighingEnabled = modules ? modules.includes('WEIGHING') : true;
            patchServices(queryClient, [variables.serviceId], () => ({
                status: weighingEnabled ? 'PENDIENTE_INGRESO' : 'EJECUTADO',
                completedAt: variables.occurredAt,
            }));
        },
    });

    queryClient.setMutationDefaults(driverMutationKeys.startRoute, {
        ...shared,
        mutationFn: (variables: StartRouteVariables) =>
            orAlreadyApplied<DriverRouteDeparture>(
                () =>
                    apiClient.post<DriverRouteDeparture>(`/api/driver-portal/routes/${variables.routeId}/start`, {
                        ...variables.input,
                        occurredAt: variables.occurredAt,
                    }),
                async () => {
                    const route = await apiClient.get<DriverRouteDetail>(
                        `/api/driver-portal/routes/${variables.routeId}`,
                    );
                    return route.departure;
                },
            ),
        onMutate: async (variables: StartRouteVariables) => {
            await cancelDriverQueries();
            queryClient.setQueryData<DriverRouteDetail>(driverPortalKeys.route(variables.routeId), (route) =>
                route
                    ? {
                          ...route,
                          departure: route.departure ?? {
                              id: `local-${variables.occurredAt}`,
                              fixedRouteId: route.id,
                              serviceDate: variables.occurredAt.slice(0, 10),
                              departedAt: variables.occurredAt,
                              lat: variables.input.lat ?? null,
                              lng: variables.input.lng ?? null,
                          },
                          vehicleDeparture: route.vehicleDeparture ?? {
                              departedAt: variables.occurredAt,
                              source: 'RUTA_FIJA',
                          },
                          stops: route.stops.map((stop) =>
                              stop.todayStatus === 'PROGRAMADO' ? { ...stop, todayStatus: 'CONFIRMADO' } : stop,
                          ),
                      }
                    : route,
            );
            queryClient.setQueryData<DriverRouteSummary[]>(driverPortalKeys.routes(), (routes) =>
                routes?.map((route) => (route.id === variables.routeId ? { ...route, startedToday: true } : route)),
            );
            queryClient.setQueryData<DriverVehicleDepartureStatus[]>(driverPortalKeys.vehicleDepartures(), (list) =>
                list?.map((status) =>
                    status.plate === variables.vehiclePlate && !status.departure
                        ? {
                              ...status,
                              departure: {
                                  departedAt: variables.occurredAt,
                                  source: 'RUTA_FIJA',
                                  checklist: variables.input.checklist ?? fullChecklistFor(queryClient),
                              },
                          }
                        : status,
                ),
            );
            patchServices(queryClient, variables.serviceIds, (service) =>
                service.status === 'PROGRAMADO'
                    ? { status: 'CONFIRMADO', confirmedAt: variables.occurredAt, vehicleDeparted: true }
                    : { vehicleDeparted: true },
            );
        },
    });

    queryClient.setMutationDefaults(driverMutationKeys.vehicleDeparture, {
        ...shared,
        mutationFn: (variables: VehicleDepartureVariables) =>
            orAlreadyApplied<DriverVehicleDepartureStatus>(
                () =>
                    apiClient.post<DriverVehicleDepartureStatus>(
                        `/api/driver-portal/vehicle/${variables.vehicleId}/departure`,
                        {
                            checklist: variables.checklist,
                            occurredAt: variables.occurredAt,
                            ...(variables.lat !== null && variables.lng !== null
                                ? { lat: variables.lat, lng: variables.lng }
                                : {}),
                        },
                    ),
                async () => {
                    const statuses = await apiClient.get<DriverVehicleDepartureStatus[]>(
                        '/api/driver-portal/vehicle/departures',
                    );
                    return statuses.find((status) => status.vehicleId === variables.vehicleId && status.departure) ?? null;
                },
            ),
        onMutate: async (variables: VehicleDepartureVariables) => {
            await cancelDriverQueries();
            queryClient.setQueryData<DriverVehicleDepartureStatus[]>(driverPortalKeys.vehicleDepartures(), (list) =>
                list?.map((status) =>
                    status.vehicleId === variables.vehicleId
                        ? {
                              ...status,
                              departure: status.departure ?? {
                                  departedAt: variables.occurredAt,
                                  source: 'VEHICULO',
                                  checklist: variables.checklist,
                              },
                          }
                        : status,
                ),
            );
            markVehicleDeparted(queryClient);
        },
    });

    queryClient.setMutationDefaults(driverMutationKeys.unload, {
        ...shared,
        mutationFn: (variables: ConfirmUnloadVariables) =>
            orAlreadyApplied<DriverDisposal>(
                () =>
                    apiClient.post<DriverDisposal>(`/api/driver-portal/disposal/${variables.tripId}/unload`, {
                        occurredAt: variables.occurredAt,
                        ...(variables.lat !== null && variables.lng !== null
                            ? { lat: variables.lat, lng: variables.lng }
                            : {}),
                    }),
                async () => {
                    const disposal = await apiClient.get<DriverDisposal>('/api/driver-portal/disposal');
                    if (disposal.status === 'NONE') return disposal;
                    const trip = disposal.trip;
                    return !trip || trip.id !== variables.tripId || trip.unloadedAt ? disposal : null;
                },
            ),
        onMutate: async (variables: ConfirmUnloadVariables) => {
            await cancelDriverQueries();
            queryClient.setQueryData<DriverDisposal>(driverPortalKeys.disposal(), (disposal) =>
                disposal && disposal.status !== 'NONE' && disposal.trip?.id === variables.tripId
                    ? { ...disposal, trip: { ...disposal.trip, unloadedAt: variables.occurredAt } }
                    : disposal,
            );
        },
    });

    const queued = new Set<number>();
    queryClient.getMutationCache().subscribe((event) => {
        const mutation = event.mutation;
        if (!mutation || !isDriverMutationKey(mutation.options.mutationKey)) return;
        const { state } = mutation;
        const variables = state.variables as Partial<DriverActionBase> | undefined;
        if (
            state.isPaused ||
            isOfflineError(state.failureReason) ||
            isSessionExpired(state.failureReason) ||
            variables?.fromFailedList
        ) {
            queued.add(mutation.mutationId);
        }
        if (event.type === 'removed') {
            queued.delete(mutation.mutationId);
            return;
        }
        if (event.type !== 'updated' || !queued.has(mutation.mutationId)) return;
        if (event.action.type === 'success') {
            queued.delete(mutation.mutationId);
            return;
        }
        if (event.action.type !== 'error') return;
        queued.delete(mutation.mutationId);
        const error = event.action.error;
        void addDriverFailedAction({
            mutationKey: mutation.options.mutationKey ?? [],
            variables: { ...(variables ?? {}), fromFailedList: undefined },
            label: variables?.label ?? 'Acción del conductor',
            occurredAt: variables?.occurredAt ?? null,
            message: error instanceof Error && error.message ? error.message : 'Error desconocido.',
        }).then(() => queryClient.invalidateQueries({ queryKey: driverFailedActionsKey }));
    });
}
