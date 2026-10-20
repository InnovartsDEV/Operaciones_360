import { useEffect, useState } from 'react';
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
import { DRIVER_SERVICE_STALE_STATUS_MESSAGE, isScheduledServiceCompleted } from '@repo/shared';
import { apiClient, type ApiError } from './api-client';
import { buildVehicleDocumentForm, type VehicleDocumentUploadInput } from './vehicle-documents';

type ServiceStatus = DriverServiceItem['status'];

const KPI_REFRESH_MS = 60_000;

export const driverPortalKeys = {
    all: ['driver-portal'] as const,
    profile: () => [...driverPortalKeys.all, 'profile'] as const,
    today: () => [...driverPortalKeys.all, 'today'] as const,
    upcoming: () => [...driverPortalKeys.all, 'upcoming'] as const,
    history: (page: number, pageSize: number) =>
        [...driverPortalKeys.all, 'history', page, pageSize] as const,
    notifications: () => [...driverPortalKeys.all, 'notifications'] as const,
    support: () => [...driverPortalKeys.all, 'support'] as const,
    routes: () => [...driverPortalKeys.all, 'routes'] as const,
    route: (id: string) => [...driverPortalKeys.all, 'routes', id] as const,
    service: (id: string) => [...driverPortalKeys.all, 'services', id] as const,
    wasteTypes: (serviceId: string) => [...driverPortalKeys.all, 'services', serviceId, 'waste-types'] as const,
    measurementUnits: () => [...driverPortalKeys.all, 'measurement-units'] as const,
    vehicle: () => [...driverPortalKeys.all, 'vehicle'] as const,
    vehicleDepartures: () => [...driverPortalKeys.all, 'vehicle', 'departures'] as const,
    disposal: () => [...driverPortalKeys.all, 'disposal'] as const,
};

const DISPOSAL_REFRESH_MS = 60_000;

export const driverDisposalQueryOptions = () =>
    queryOptions({
        queryKey: driverPortalKeys.disposal(),
        queryFn: () => apiClient.get<DriverDisposal>('/api/driver-portal/disposal'),
        refetchInterval: DISPOSAL_REFRESH_MS,
        refetchOnWindowFocus: true,
    });

export function useDriverDisposal() {
    return useQuery(driverDisposalQueryOptions());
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
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (vehicleId: string) => {
            const position = await getCurrentPositionOnce();
            return apiClient.post<DriverVehicleDepartureStatus>(`/api/driver-portal/vehicle/${vehicleId}/departure`, {
                checklist: { documents: true, maintenance: true, fuel: true, safetyKit: true },
                ...(position ? { lat: position.lat, lng: position.lng } : {}),
            });
        },
        onSuccess: async (status) => {
            toast.success(`Salida del vehículo ${status.plate} registrada.`, {
                description: 'Ya puedes iniciar ruta en tus servicios de hoy.',
            });
            await queryClient.invalidateQueries({ queryKey: driverPortalKeys.all });
        },
        onError: async (err) => {
            toast.error((err as ApiError).message ?? 'No se pudo registrar la salida.');
            await queryClient.invalidateQueries({ queryKey: driverPortalKeys.all });
        },
    });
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

export function useStartDriverRoute(routeId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (input: StartRoute) =>
            apiClient.post<DriverRouteDeparture>(`/api/driver-portal/routes/${routeId}/start`, input),
        onSuccess: async (departure) => {
            if (departure.lat === null || departure.lng === null) {
                toast.success('Ruta iniciada.', {
                    description: 'No se pudo registrar la ubicación exacta de salida.',
                });
            } else {
                toast.success('Ruta iniciada.');
            }
            await queryClient.invalidateQueries({ queryKey: driverPortalKeys.all });
        },
        onError: (err) => {
            toast.error((err as ApiError).message ?? 'No se pudo iniciar la ruta.');
        },
    });
}

export function useConfirmDriverUnload() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (tripId: string) => {
            const position = await getCurrentPositionOnce();
            return apiClient.post<DriverDisposal>(
                `/api/driver-portal/disposal/${tripId}/unload`,
                position ? { lat: position.lat, lng: position.lng } : {},
            );
        },
        onSuccess: async () => {
            toast.success('Descarga confirmada.', { description: 'Pasa por la báscula de salida.' });
            await queryClient.invalidateQueries({ queryKey: driverPortalKeys.all });
        },
        onError: async (err) => {
            toast.error((err as ApiError).message ?? 'No se pudo confirmar la descarga.');
            await queryClient.invalidateQueries({ queryKey: driverPortalKeys.all });
        },
    });
}

export type DriverNextAction = { label: string; action: 'advance' | 'collect' | 'none' | 'start-route' };

export const NEXT_ACTION: Record<ServiceStatus, { label: string; action: 'advance' | 'collect' | 'none' }> = {
    PROGRAMADO: { label: 'Confirmar tripulación', action: 'advance' },
    CONFIRMADO: { label: 'Iniciar ruta', action: 'advance' },
    EN_RUTA: { label: 'Marcar llegada al cliente', action: 'advance' },
    RECOLECTANDO: { label: 'Iniciar recolección', action: 'collect' },
    PENDIENTE_INGRESO: { label: 'Pendiente de ingreso a báscula', action: 'none' },
    EJECUTADO: { label: 'Servicio completado ✓', action: 'none' },
    CANCELADO: { label: 'Servicio cancelado', action: 'none' },
};

export const FIXED_ROUTE_START_NOTICE = 'Confirma la tripulación e inicia la ruta desde Mis rutas';

export function nextActionFor(service: Pick<DriverServiceItem, 'status' | 'sourceType'>): DriverNextAction {
    if (service.sourceType === 'FIXED_ROUTE' && service.status === 'PROGRAMADO') {
        return { label: 'Ir a Mis rutas', action: 'start-route' };
    }
    return NEXT_ACTION[service.status];
}

const ADVANCE_TOAST: Partial<Record<ServiceStatus, string>> = {
    PROGRAMADO: 'Tripulación confirmada.',
    CONFIRMADO: 'Servicio en ruta.',
    EN_RUTA: 'Llegada al cliente registrada.',
};

export function useAdvanceDriverService() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (service: { id: string; status: ServiceStatus }) =>
            apiClient
                .post<DriverServiceItem>(`/api/driver-portal/services/${service.id}/advance`, {
                    from: service.status,
                })
                .then((item) => ({ item, from: service.status })),
        onSuccess: async ({ from }) => {
            toast.success(ADVANCE_TOAST[from] ?? 'Servicio actualizado.');
            await queryClient.invalidateQueries({ queryKey: driverPortalKeys.all });
        },
        onError: async (err) => {
            toast.error((err as ApiError).message ?? 'No se pudo avanzar el servicio.');
            if ((err as ApiError).message === DRIVER_SERVICE_STALE_STATUS_MESSAGE) {
                await queryClient.invalidateQueries({ queryKey: driverPortalKeys.all });
            }
        },
    });
}

export type CollectionInput = {
    serviceId: string;
    photos: File[];
    manifestNumber: string;
    discharges: { wasteTypeId: string; quantity: number; measurementUnitId: string }[];
};

export function useRecordCollection() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ serviceId, photos, manifestNumber, discharges }: CollectionInput) => {
            const formData = new FormData();
            photos.forEach((photo) => formData.append('photos', photo));
            formData.append('manifestNumber', manifestNumber);
            formData.append('discharges', JSON.stringify(discharges));
            return apiClient.postForm<DriverServiceDetail>(
                `/api/driver-portal/services/${serviceId}/collection`,
                formData,
            );
        },
        onSuccess: async (detail) => {
            toast.success(
                detail.status === 'PENDIENTE_INGRESO'
                    ? 'Recolección registrada. Servicio pendiente de ingreso a báscula.'
                    : 'Recolección registrada. Servicio completado.',
            );
            await queryClient.invalidateQueries({ queryKey: driverPortalKeys.all });
        },
    });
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
