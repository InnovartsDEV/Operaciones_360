import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    ClientPortalNotificationList,
    ClientPortalService,
    ClientPortalServiceDetail,
    ClientPortalServiceTab,
    ClientPortalServiceWaste,
    DisposalTripTicketStage,
    ScheduledServiceStatus,
} from '@repo/shared';
import { apiClient, type ApiError } from '../../../../lib/api-client';
import { WASTE_PORTAL_TERMS, type PortalTerms } from './portal-terms';

const NOTIFICATIONS_FALLBACK_POLL_MS = 300_000;

export const portalServiceKeys = {
    all: ['client-portal-services'] as const,
    list: (tab: ClientPortalServiceTab) => ['client-portal-services', 'list', tab] as const,
    detail: (id: string) => ['client-portal-services', 'detail', id] as const,
    notifications: ['client-portal-notifications'] as const,
};

export const SERVICE_STATUS_LABEL: Record<ScheduledServiceStatus, string> = {
    PROGRAMADO: 'Programado',
    CONFIRMADO: 'Confirmado',
    EN_RUTA: 'En ruta',
    RECOLECTANDO: 'Recolectando',
    PENDIENTE_INGRESO: 'Recolectado',
    EJECUTADO: 'Ejecutado',
    CANCELADO: 'Cancelado',
};

const serviceDateFormatter = new Intl.DateTimeFormat('es-CO', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
});

const OVERDUE_CANDIDATE_STATUSES: readonly ScheduledServiceStatus[] = [
    'PROGRAMADO',
    'CONFIRMADO',
    'EN_RUTA',
    'RECOLECTANDO',
];

function bogotaToday(): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Bogota',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

export function isServiceOverdue(service: Pick<ClientPortalService, 'serviceDate' | 'status'>): boolean {
    return OVERDUE_CANDIDATE_STATUSES.includes(service.status) && service.serviceDate < bogotaToday();
}

export function formatServiceDate(service: Pick<ClientPortalService, 'serviceDate' | 'pickupTime'>): string {
    const date = serviceDateFormatter.format(new Date(`${service.serviceDate}T00:00:00Z`));
    return service.pickupTime ? `${date} · ${service.pickupTime}` : date;
}

export function serviceOrigin(service: ClientPortalService): string {
    if (service.wasteRequest) return `Solicitud ${service.wasteRequest.folio}`;
    return service.fixedRouteName ? `Ruta fija · ${service.fixedRouteName}` : 'Ruta fija';
}

export function formatServiceWaste(waste: ClientPortalServiceWaste, terms: PortalTerms = WASTE_PORTAL_TERMS): string {
    const name = waste.wasteTypeName ?? terms.itemTitle;
    if (waste.quantity === null) return name;
    return `${name} · ${waste.quantity.toLocaleString('es-CO')}${waste.unitName ? ` ${waste.unitName}` : ''}`;
}

export function portalWeighingTicketUrl(tripId: string, stage: DisposalTripTicketStage) {
    return `${import.meta.env.VITE_API_URL}/api/customer-portal/weighings/${encodeURIComponent(tripId)}/ticket?stage=${stage}`;
}

export function portalServicePhotoUrl(serviceId: string, photoId: string) {
    return `${import.meta.env.VITE_API_URL}/api/customer-portal/services/${encodeURIComponent(serviceId)}/collection-evidence/photos/${encodeURIComponent(photoId)}`;
}

export function usePortalServices(tab: ClientPortalServiceTab) {
    return useQuery({
        queryKey: portalServiceKeys.list(tab),
        queryFn: () => apiClient.get<ClientPortalService[]>(`/api/customer-portal/services?tab=${tab}`),
    });
}

export function usePortalService(serviceId: string) {
    return useQuery({
        queryKey: portalServiceKeys.detail(serviceId),
        queryFn: () =>
            apiClient.get<ClientPortalServiceDetail>(`/api/customer-portal/services/${encodeURIComponent(serviceId)}`),
        retry: (failureCount, err) => (err as ApiError).statusCode !== 404 && failureCount < 2,
    });
}

export function usePortalNotifications() {
    return useQuery({
        queryKey: portalServiceKeys.notifications,
        queryFn: () => apiClient.get<ClientPortalNotificationList>('/api/customer-portal/notifications'),
        refetchInterval: NOTIFICATIONS_FALLBACK_POLL_MS,
        refetchOnWindowFocus: true,
    });
}

export function useMarkNotificationRead() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) =>
            apiClient.patch<void>(`/api/customer-portal/notifications/${encodeURIComponent(id)}/read`),
        onSettled: () => queryClient.invalidateQueries({ queryKey: portalServiceKeys.notifications }),
    });
}

export function useMarkAllNotificationsRead() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () => apiClient.patch<void>('/api/customer-portal/notifications/read-all'),
        onSettled: () => queryClient.invalidateQueries({ queryKey: portalServiceKeys.notifications }),
    });
}
