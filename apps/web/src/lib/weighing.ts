import { queryOptions } from '@tanstack/react-query';
import type {
    DisposalTrip,
    DisposalTripStatus,
    OrganizationWeighingSettings,
    UpdateOrganizationWeighing,
    WeighingPlateLookup,
} from '@repo/shared';
import { apiClient } from './api-client';
import { STALE } from './query-config';

export type WeighingTripFilters = {
    status: DisposalTripStatus | null;
    date: string | null;
};

export const weighingKeys = {
    all: () => ['weighing'] as const,
    trips: (filters: WeighingTripFilters) => ['weighing', 'trips', filters.status, filters.date] as const,
};

export function weighingTripsQueryOptions(filters: WeighingTripFilters) {
    const params = new URLSearchParams();
    if (filters.status) params.set('status', filters.status);
    if (filters.date) params.set('date', filters.date);
    const query = params.toString();
    return queryOptions({
        queryKey: weighingKeys.trips(filters),
        queryFn: () => apiClient.get<DisposalTrip[]>(`/api/weighing/trips${query ? `?${query}` : ''}`),
        staleTime: STALE.transactional,
        refetchInterval: 60_000,
    });
}

export const weighingSettingsQueryKey = ['weighing-settings'] as const;

export function weighingSettingsQueryOptions() {
    return queryOptions({
        queryKey: weighingSettingsQueryKey,
        queryFn: () => apiClient.get<OrganizationWeighingSettings>('/api/organization/weighing-settings'),
        staleTime: STALE.reference,
    });
}

export function updateWeighingSettings(input: UpdateOrganizationWeighing) {
    return apiClient.patch<OrganizationWeighingSettings>('/api/organization/weighing-settings', input);
}

export function lookupTripByPlate(plate: string, vehicleId?: string) {
    const query = vehicleId ? `?vehicleId=${encodeURIComponent(vehicleId)}` : '';
    return apiClient.get<WeighingPlateLookup>(
        `/api/weighing/trips/by-plate/${encodeURIComponent(plate.trim())}${query}`,
    );
}

export const DISPOSAL_TRIP_STATUS_LABEL: Record<DisposalTripStatus, string> = {
    PENDIENTE_INGRESO: 'Pendiente de ingreso',
    EN_PLANTA: 'En planta',
    FINALIZADO: 'Finalizado',
};

const weightFormatter = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });

export function formatWeightKg(value: number | null | undefined): string {
    if (value === null || value === undefined) return '—';
    return `${weightFormatter.format(value)} kg`;
}

const timeFormatter = new Intl.DateTimeFormat('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Bogota',
});

export function formatWeighingTime(value: string | null | undefined): string {
    if (!value) return '—';
    return timeFormatter.format(new Date(value));
}
