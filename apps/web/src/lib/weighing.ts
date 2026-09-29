import { queryOptions } from '@tanstack/react-query';
import type {
    DisposalTrip,
    DisposalTripStatus,
    OrganizationWeighingSettings,
    ScaleReading,
    UpdateOrganizationWeighing,
    WeighingTripDetail,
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

export function fetchTripDetail(tripId: string) {
    return apiClient.get<WeighingTripDetail>(`/api/weighing/trips/${encodeURIComponent(tripId)}/detail`);
}

export function readScaleWeight(scaleId: string) {
    return apiClient.post<ScaleReading>(`/api/weighing/scales/${encodeURIComponent(scaleId)}/read`, {});
}

function normalizeSearch(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[s-]+/g, ' ')
        .trim()
        .toLowerCase();
}

export function matchesTripSearch(trip: DisposalTrip, driverName: string | null, query: string): boolean {
    const needle = normalizeSearch(query);
    if (!needle) return true;
    const haystack = [
        trip.plate,
        driverName,
        ...trip.entries.flatMap((entry) => [entry.clientName, entry.generatorName, entry.manifestNumber]),
    ]
        .filter((value): value is string => !!value)
        .map(normalizeSearch);
    const compactNeedle = needle.replace(/ /g, '');
    return haystack.some((value) => value.includes(needle) || value.replace(/ /g, '').includes(compactNeedle));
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
