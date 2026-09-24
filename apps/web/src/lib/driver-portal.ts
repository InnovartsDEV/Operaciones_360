import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
    DriverHistoryPage,
    DriverNotification,
    DriverProfile,
    DriverRouteDetail,
    DriverRouteSummary,
    DriverServiceDetail,
    DriverServiceItem,
    DriverSupportInfo,
} from '@repo/shared';
import { apiClient, type ApiError } from './api-client';

const KPI_REFRESH_MS = 60_000;

export const driverPortalKeys = {
    all: ['driver-portal'] as const,
    profile: () => [...driverPortalKeys.all, 'profile'] as const,
    today: () => [...driverPortalKeys.all, 'today'] as const,
    history: (page: number) => [...driverPortalKeys.all, 'history', page] as const,
    notifications: () => [...driverPortalKeys.all, 'notifications'] as const,
    support: () => [...driverPortalKeys.all, 'support'] as const,
    routes: () => [...driverPortalKeys.all, 'routes'] as const,
    route: (id: string) => [...driverPortalKeys.all, 'routes', id] as const,
    service: (id: string) => [...driverPortalKeys.all, 'services', id] as const,
};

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

export const driverHistoryQueryOptions = (page: number) =>
    queryOptions({
        queryKey: driverPortalKeys.history(page),
        queryFn: () => apiClient.get<DriverHistoryPage>(`/api/driver-portal/history?page=${page}`),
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

export function completeDriverService(serviceId: string) {
    return apiClient.post<DriverServiceItem>(`/api/driver-portal/services/${serviceId}/complete`);
}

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

export function useCompleteDriverService(onSettled?: () => void) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (serviceId: string) => completeDriverService(serviceId),
        onSuccess: async () => {
            toast.success('Servicio marcado como completado.');
            await queryClient.invalidateQueries({ queryKey: driverPortalKeys.all });
        },
        onError: (err) => {
            toast.error((err as ApiError).message ?? 'No se pudo completar el servicio.');
        },
        onSettled,
    });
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
