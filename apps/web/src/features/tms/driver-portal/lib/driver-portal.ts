import { useEffect, useRef, useState } from 'react';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
    DriverDisposal,
    DriverHistoryPage,
    DriverMeasurementUnit,
    DriverRouteDeparture,
    DriverVehicle,
    DriverVehicleDepartureStatus,
    StartRoute,
    VehicleDocumentType,
    DriverNotification,
    DriverProfile,
    DriverRouteDetail,
    DriverRouteSummary,
    DriverServiceDetail,
    DriverServiceItem,
    DriverSupportInfo,
    DriverWasteType,
} from '@repo/shared';
import { isScheduledServiceCompleted } from '@repo/shared';
import { apiClient, isOfflineError, type ApiError } from '../../../../lib/api-client';
import { compressImages } from '../../../../lib/compress-image';
import { driverMutationKeys, driverPortalKeys } from './driver-portal-keys';
import type {
    AdvanceServiceVariables,
    ConfirmUnloadVariables,
    RecordCollectionVariables,
    StartRouteVariables,
    VehicleDepartureVariables,
} from './driver-portal-mutations';
import type { DriverTerms } from './driver-terms';
import { buildVehicleDocumentForm, type VehicleDocumentUploadInput } from '../../fleet/lib/vehicle-documents';

type ServiceStatus = DriverServiceItem['status'];

const KPI_REFRESH_MS = 60_000;

export { driverPortalKeys };

const QUEUED_MESSAGE = 'Sin conexión. Quedó guardado en el dispositivo y se enviará al recuperar la señal.';

type ActionToast = { title: string; description?: string };

function useDriverAction<TData, TVariables>({
    mutationKey,
    successMessage,
    errorMessage,
}: {
    mutationKey: readonly unknown[];
    successMessage: (data: TData, variables: TVariables) => ActionToast;
    errorMessage?: string;
}) {
    const wasQueued = useRef(false);
    const onDoneRef = useRef<(() => void) | null>(null);
    const [preparing, setPreparing] = useState(false);
    const mutation = useMutation<TData, ApiError, TVariables>({
        mutationKey,
        onSuccess: (data, variables) => {
            if (wasQueued.current) return;
            const { title, description } = successMessage(data, variables);
            toast.success(title, description ? { description } : undefined);
        },
        onError: (error) => {
            if (!wasQueued.current && errorMessage) toast.error(error.message || errorMessage);
        },
    });
    const queued = mutation.isPending && (mutation.isPaused || isOfflineError(mutation.failureReason));

    useEffect(() => {
        if (!queued) return;
        wasQueued.current = true;
        const done = onDoneRef.current;
        onDoneRef.current = null;
        toast.info(QUEUED_MESSAGE);
        done?.();
    }, [queued]);

    async function submit(build: () => TVariables | Promise<TVariables>, onDone?: () => void) {
        wasQueued.current = false;
        setPreparing(true);
        let variables: TVariables;
        try {
            variables = await build();
        } finally {
            setPreparing(false);
        }
        onDoneRef.current = onDone ?? null;
        mutation.mutate(variables, {
            onSuccess: () => {
                const done = onDoneRef.current;
                onDoneRef.current = null;
                done?.();
            },
        });
    }

    return {
        submit,
        preparing,
        isBusy: preparing || (mutation.isPending && !queued),
        error: queued ? null : mutation.error,
    };
}

function nowIso() {
    return new Date().toISOString();
}

const DISPOSAL_REFRESH_MS = 60_000;

export const driverDisposalQueryOptions = (enabled = true) =>
    queryOptions({
        queryKey: driverPortalKeys.disposal(),
        queryFn: () => apiClient.get<DriverDisposal>('/api/driver-portal/disposal'),
        refetchInterval: enabled ? DISPOSAL_REFRESH_MS : false,
        refetchOnWindowFocus: enabled,
        enabled,
    });

export function useDriverDisposal(enabled = true) {
    return useQuery(driverDisposalQueryOptions(enabled));
}

export const driverProfileQueryOptions = () =>
    queryOptions({
        queryKey: driverPortalKeys.profile(),
        queryFn: () => apiClient.get<DriverProfile>('/api/driver-portal/profile'),
        refetchInterval: KPI_REFRESH_MS,
        refetchOnWindowFocus: true,
    });

export const driverTodayQueryOptions = () =>
    queryOptions({
        queryKey: driverPortalKeys.today(),
        queryFn: () => apiClient.get<DriverServiceItem[]>('/api/driver-portal/services/today'),
        refetchOnWindowFocus: true,
    });

export const driverHistoryQueryOptions = (page: number, pageSize: number) =>
    queryOptions({
        queryKey: driverPortalKeys.history(page, pageSize),
        queryFn: () =>
            apiClient.get<DriverHistoryPage>(
                `/api/driver-portal/history?page=${page}&pageSize=${pageSize}`,
            ),
    });

export const driverNotificationsQueryOptions = () =>
    queryOptions({
        queryKey: driverPortalKeys.notifications(),
        queryFn: () => apiClient.get<DriverNotification[]>('/api/driver-portal/notifications'),
    });

export const driverSupportQueryOptions = () =>
    queryOptions({
        queryKey: driverPortalKeys.support(),
        queryFn: () => apiClient.get<DriverSupportInfo>('/api/driver-portal/support'),
    });

export const driverWasteTypesQueryOptions = (serviceId: string) =>
    queryOptions({
        queryKey: driverPortalKeys.wasteTypes(serviceId),
        queryFn: () => apiClient.get<DriverWasteType[]>(`/api/driver-portal/services/${serviceId}/waste-types`),
        staleTime: 5 * 60_000,
    });

export const driverMeasurementUnitsQueryOptions = () =>
    queryOptions({
        queryKey: driverPortalKeys.measurementUnits(),
        queryFn: () => apiClient.get<DriverMeasurementUnit[]>('/api/driver-portal/measurement-units'),
        staleTime: 5 * 60_000,
    });

export const driverUpcomingQueryOptions = () =>
    queryOptions({
        queryKey: driverPortalKeys.upcoming(),
        queryFn: () => apiClient.get<DriverServiceItem[]>('/api/driver-portal/services/upcoming'),
        refetchOnWindowFocus: true,
    });

export const driverRoutesQueryOptions = () =>
    queryOptions({
        queryKey: driverPortalKeys.routes(),
        queryFn: () => apiClient.get<DriverRouteSummary[]>('/api/driver-portal/routes'),
    });

export const driverRouteQueryOptions = (id: string) =>
    queryOptions({
        queryKey: driverPortalKeys.route(id),
        queryFn: () => apiClient.get<DriverRouteDetail>(`/api/driver-portal/routes/${id}`),
    });

export const driverServiceQueryOptions = (id: string) =>
    queryOptions({
        queryKey: driverPortalKeys.service(id),
        queryFn: () => apiClient.get<DriverServiceDetail>(`/api/driver-portal/services/${id}`),
    });

export const driverVehicleQueryOptions = () =>
    queryOptions({
        queryKey: driverPortalKeys.vehicle(),
        queryFn: () => apiClient.get<DriverVehicle>('/api/driver-portal/vehicle'),
        refetchOnWindowFocus: true,
    });

export const driverVehicleDeparturesQueryOptions = () =>
    queryOptions({
        queryKey: driverPortalKeys.vehicleDepartures(),
        queryFn: () => apiClient.get<DriverVehicleDepartureStatus[]>('/api/driver-portal/vehicle/departures'),
        refetchOnWindowFocus: true,
    });

export function useRegisterVehicleDeparture() {
    const action = useDriverAction<DriverVehicleDepartureStatus, VehicleDepartureVariables>({
        mutationKey: driverMutationKeys.vehicleDeparture,
        successMessage: (status) => ({
            title: `Salida del vehículo ${status.plate} registrada.`,
            description: 'Ya puedes iniciar ruta en tus servicios de hoy.',
        }),
        errorMessage: 'No se pudo registrar la salida.',
    });
    return {
        ...action,
        register: (
            vehicle: Pick<DriverVehicleDepartureStatus, 'vehicleId' | 'plate'>,
            checklist: Record<string, boolean>,
        ) => {
            const occurredAt = nowIso();
            return action.submit(async () => {
                const position = await getCurrentPositionOnce();
                return {
                    vehicleId: vehicle.vehicleId,
                    lat: position?.lat ?? null,
                    lng: position?.lng ?? null,
                    checklist: { ...checklist },
                    occurredAt,
                    label: `Salida del vehículo ${vehicle.plate}`,
                };
            });
        },
    };
}

export function driverVehicleDocumentUrl(type: VehicleDocumentType) {
    return `${import.meta.env.VITE_API_URL}/api/driver-portal/vehicle/documents/${type}/file`;
}

export function useUploadDriverVehicleDocument() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ type, ...input }: VehicleDocumentUploadInput & { type: VehicleDocumentType }) =>
            apiClient.postForm<unknown>(
                `/api/driver-portal/vehicle/documents/${type}`,
                buildVehicleDocumentForm(input),
            ),
        onSuccess: async () => {
            toast.success('Documento cargado.');
            await queryClient.invalidateQueries({ queryKey: driverPortalKeys.vehicle() });
        },
    });
}

export function getCurrentPositionOnce(timeoutMs = 8_000): Promise<LatLng | null> {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return Promise.resolve(null);
    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
        );
    });
}

export function useStartDriverRoute(route: DriverRouteDetail) {
    const action = useDriverAction<DriverRouteDeparture, StartRouteVariables>({
        mutationKey: driverMutationKeys.startRoute,
        successMessage: (departure) =>
            departure.lat === null || departure.lng === null
                ? { title: 'Ruta iniciada.', description: 'No se pudo registrar la ubicación exacta de salida.' }
                : { title: 'Ruta iniciada.' },
        errorMessage: 'No se pudo iniciar la ruta.',
    });
    return {
        ...action,
        start: (input: Omit<StartRoute, 'occurredAt' | 'lat' | 'lng'>, onDone?: () => void) => {
            const occurredAt = nowIso();
            return action.submit(async () => {
                const position = await getCurrentPositionOnce();
                return {
                    routeId: route.id,
                    input: { ...input, ...(position ? { lat: position.lat, lng: position.lng } : {}) },
                    serviceIds: route.stops.flatMap((stop) =>
                        stop.todayScheduledServiceId ? [stop.todayScheduledServiceId] : [],
                    ),
                    vehiclePlate: route.vehiclePlate,
                    occurredAt,
                    label: `Iniciar ruta · ${route.name ?? 'Ruta fija'}`,
                };
            }, onDone);
        },
    };
}

export function useConfirmDriverUnload() {
    const action = useDriverAction<DriverDisposal, ConfirmUnloadVariables>({
        mutationKey: driverMutationKeys.unload,
        successMessage: () => ({ title: 'Descarga confirmada.', description: 'Pasa por la báscula de salida.' }),
        errorMessage: 'No se pudo confirmar la descarga.',
    });
    return {
        ...action,
        confirm: (tripId: string) => {
            const occurredAt = nowIso();
            return action.submit(async () => {
                const position = await getCurrentPositionOnce();
                return {
                    tripId,
                    lat: position?.lat ?? null,
                    lng: position?.lng ?? null,
                    occurredAt,
                    label: 'Confirmar descarga en planta',
                };
            });
        },
    };
}

export type DriverNextAction = { label: string; action: 'advance' | 'collect' | 'none' | 'start-route' };

export function nextActionMap(
    terms: DriverTerms,
): Record<ServiceStatus, { label: string; action: 'advance' | 'collect' | 'none' }> {
    return {
        PROGRAMADO: { label: 'Confirmar tripulación', action: 'advance' },
        CONFIRMADO: { label: 'Iniciar ruta', action: 'advance' },
        EN_RUTA: { label: 'Marcar llegada al cliente', action: 'advance' },
        RECOLECTANDO: { label: terms.startCollection, action: 'collect' },
        PENDIENTE_INGRESO: {
            label: terms.weighingEnabled ? 'Pendiente de ingreso a báscula' : 'Servicio completado',
            action: 'none',
        },
        EJECUTADO: { label: 'Servicio completado ✓', action: 'none' },
        CANCELADO: { label: 'Servicio cancelado', action: 'none' },
    };
}

export const FIXED_ROUTE_START_NOTICE = 'Confirma la tripulación e inicia la ruta desde Mis rutas';

export function nextActionFor(
    service: Pick<DriverServiceItem, 'status' | 'sourceType'>,
    terms: DriverTerms,
): DriverNextAction {
    if (service.sourceType === 'FIXED_ROUTE' && service.status === 'PROGRAMADO') {
        return { label: 'Ir a Mis rutas', action: 'start-route' };
    }
    return nextActionMap(terms)[service.status];
}

const ADVANCE_TOAST: Partial<Record<ServiceStatus, string>> = {
    PROGRAMADO: 'Tripulación confirmada.',
    CONFIRMADO: 'Servicio en ruta.',
    EN_RUTA: 'Llegada al cliente registrada.',
};

export function useAdvanceDriverService(terms: DriverTerms) {
    const action = useDriverAction<DriverServiceItem, AdvanceServiceVariables>({
        mutationKey: driverMutationKeys.advance,
        successMessage: (_item, variables) => ({ title: ADVANCE_TOAST[variables.from] ?? 'Servicio actualizado.' }),
        errorMessage: 'No se pudo avanzar el servicio.',
    });
    return {
        ...action,
        advance: (service: Pick<DriverServiceItem, 'id' | 'status' | 'clientName' | 'label'>) =>
            action.submit(() => ({
                serviceId: service.id,
                from: service.status,
                occurredAt: nowIso(),
                label: `${nextActionMap(terms)[service.status].label} · ${service.clientName ?? service.label ?? 'Servicio'}`,
            })),
    };
}

export type CollectionInput = {
    serviceId: string;
    serviceName: string;
    photos: File[];
    manifestNumber: string;
    receivedByName: string;
    receivedByDocument: string;
    signature: File | null;
    discharges: { wasteTypeId: string; quantity: number; measurementUnitId: string }[];
};

export function useRecordCollection(terms: DriverTerms) {
    const action = useDriverAction<DriverServiceDetail, RecordCollectionVariables>({
        mutationKey: driverMutationKeys.collection,
        successMessage: (detail) => ({
            title:
                detail.status === 'PENDIENTE_INGRESO'
                    ? terms.wasteEnabled
                        ? 'Recolección registrada. Servicio pendiente de ingreso a báscula.'
                        : 'Servicio registrado. Pendiente de ingreso a báscula.'
                    : terms.wasteEnabled
                      ? 'Recolección registrada. Servicio completado.'
                      : 'Servicio registrado. Completado.',
        }),
    });
    return {
        ...action,
        record: ({ serviceName, ...input }: CollectionInput, onDone?: () => void) => {
            const occurredAt = nowIso();
            return action.submit(
                async () => ({
                    ...input,
                    photos: await compressImages(input.photos),
                    occurredAt,
                    label: `${terms.collectionLabel} · ${serviceName}`,
                }),
                onDone,
            );
        },
    };
}

export function collectionPhotoUrl(serviceId: string, photoId: string) {
    return `${import.meta.env.VITE_API_URL}/api/driver-portal/services/${serviceId}/collection/photos/${photoId}`;
}

export function splitTodayServices(services: DriverServiceItem[]) {
    const active = services.find((s) => s.status === 'EN_RUTA' || s.status === 'RECOLECTANDO');
    const pending = services.filter((s) => s.status === 'CONFIRMADO' || s.status === 'PROGRAMADO');
    const next = active ?? pending[0] ?? null;
    return {
        next,
        upcoming: pending.filter((s) => s.id !== next?.id),
        completed: services.filter((s) => isScheduledServiceCompleted(s.status)),
    };
}

export type LatLng = { lat: number; lng: number };

export function haversineKm(a: LatLng, b: LatLng) {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function distanceTo(position: LatLng | null, service: DriverServiceItem) {
    if (!position || service.lat === null || service.lng === null) return null;
    return haversineKm(position, { lat: service.lat, lng: service.lng });
}

export function useDriverPosition() {
    const [position, setPosition] = useState<LatLng | null>(null);
    useEffect(() => {
        if (!('geolocation' in navigator)) return;
        const watchId = navigator.geolocation.watchPosition(
            (p) => setPosition({ lat: p.coords.latitude, lng: p.coords.longitude }),
            () => setPosition(null),
            { maximumAge: 60_000, timeout: 20_000 },
        );
        return () => navigator.geolocation.clearWatch(watchId);
    }, []);
    return position;
}

const DATE_FORMATTER = new Intl.DateTimeFormat('es-CO', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Bogota',
});

const TIME_FORMATTER = new Intl.DateTimeFormat('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Bogota',
});

export function formatServiceDate(isoDate: string) {
    return DATE_FORMATTER.format(new Date(`${isoDate}T00:00:00.000Z`));
}

export function formatDateTime(iso: string) {
    return DATE_TIME_FORMATTER.format(new Date(iso));
}

export function formatTime(iso: string) {
    return TIME_FORMATTER.format(new Date(iso));
}

export function firstName(fullName: string) {
    return fullName.trim().split(/\s+/)[0] ?? fullName;
}

export function initials(fullName: string) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    return parts
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
}
