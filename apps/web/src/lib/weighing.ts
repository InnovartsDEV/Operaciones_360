import { queryOptions } from '@tanstack/react-query';
import {
    NET_WEIGHT_METHOD_LABEL,
    type DisposalTrip,
    type DisposalTripStatus,
    type DisposalUnloadSource,
    type NetWeightMethod,
    type OrganizationWeighingSettings,
    type UpdateOrganizationWeighing,
    type WeighingTripDetail,
} from '@repo/shared';
import { apiClient, ApiError, OFFLINE_MESSAGE } from './api-client';
import { translateApiMessage } from './i18n-errors';
import { queryClient } from './query-client';
import { STALE } from './query-config';
import { readScaleFromAgent } from './scale-agent';
import { readScaleFromSerial } from './scale-serial';

export type WeighingTripFilters = {
    status: DisposalTripStatus | null;
    date: string | null;
};

export const weighingKeys = {
    all: () => ['weighing'] as const,
    trips: (filters: WeighingTripFilters) => ['weighing', 'trips', filters.status, filters.date] as const,
    plateLookup: (plate: string) => ['weighing', 'plate-lookup', plate] as const,
};

export function weighingTripsQueryOptions(filters: WeighingTripFilters) {
    const params = new URLSearchParams();
    if (filters.status) params.set('status', filters.status);
    if (filters.date) params.set('date', filters.date);
    const query = params.toString();
    return queryOptions({
        queryKey: weighingKeys.trips(filters),
        queryFn: () => apiClient.get<DisposalTrip[]>(`/api/weighings/trips${query ? `?${query}` : ''}`),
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
    return apiClient.get<WeighingTripDetail>(`/api/weighings/trips/${encodeURIComponent(tripId)}/detail`);
}

export function confirmTripUnload(tripId: string) {
    return apiClient.post<DisposalTrip>(`/api/weighings/trips/${encodeURIComponent(tripId)}/unload`, {});
}

export async function readScaleWeight(scaleCode: string) {
    const settings = await queryClient
        .fetchQuery({ ...weighingSettingsQueryOptions(), staleTime: 0 })
        .catch(() => queryClient.getQueryData<OrganizationWeighingSettings>(weighingSettingsQueryKey));
    console.log('[Báscula]', 'Configuración cargada:', settings ? settings.scaleReader : 'no');
    if (settings?.scaleReader === 'serial') {
        return readScaleFromSerial(scaleCode, settings.scaleSerial);
    }
    return readScaleFromAgent(scaleCode, settings?.scaleAgent ?? { url: null, request: null, aesKey: null, aesIv: null });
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

export function tripUsesTare(trip: { netWeightMethod: NetWeightMethod | null }): boolean {
    return trip.netWeightMethod === 'ENTRADA_TARA';
}

export function canRegisterExit(trip: {
    netWeightMethod: NetWeightMethod | null;
    unloadedAt: string | null;
    unloadConfirmationRequired: boolean;
}): boolean {
    return !tripUsesTare(trip) && (!!trip.unloadedAt || !trip.unloadConfirmationRequired);
}

export const UNLOAD_SOURCE_LABEL: Record<DisposalUnloadSource, string> = {
    CONDUCTOR: 'Por el conductor',
    BASCULA: 'Por báscula',
    SISTEMA: 'Automática (no requerida)',
};

const TARE_EXIT_OFFSET_MS = 15 * 60 * 1000;

export function tripExitAt(trip: {
    status: DisposalTripStatus;
    netWeightMethod: NetWeightMethod | null;
    entryAt: string | null;
    exitAt: string | null;
}): string | null {
    if (tripUsesTare(trip) && trip.status === 'FINALIZADO' && trip.entryAt) {
        return new Date(new Date(trip.entryAt).getTime() + TARE_EXIT_OFFSET_MS).toISOString();
    }
    return trip.exitAt;
}

export function formatNetWeightMethod(method: NetWeightMethod | null): string {
    return method ? NET_WEIGHT_METHOD_LABEL[method] : '—';
}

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

const EXPORT_FALLBACK_ERROR = 'No se pudo generar el archivo de Excel.';

async function exportErrorFromResponse(response: Response): Promise<ApiError> {
    try {
        const body = (await response.json()) as { message?: string; statusCode?: number };
        const status = body.statusCode ?? response.status;
        return new ApiError(translateApiMessage(body.message, { status }) || EXPORT_FALLBACK_ERROR, status);
    } catch {
        return new ApiError(EXPORT_FALLBACK_ERROR, response.status);
    }
}

function filenameFromDisposition(header: string | null): string | null {
    if (!header) return null;
    const match = /filename="([^"]+)"/i.exec(header);
    return match ? match[1] : null;
}

export async function downloadWeighingExport(range: {
    from: string;
    to: string;
}): Promise<{ filename: string; empty: boolean }> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new ApiError(OFFLINE_MESSAGE, 0, true);
    }
    const params = new URLSearchParams({ from: range.from, to: range.to });
    let response: Response;
    try {
        response = await fetch(`${import.meta.env.VITE_API_URL}/api/weighings/trips/export?${params.toString()}`, {
            credentials: 'include',
        });
    } catch (error) {
        if (error instanceof TypeError) throw new ApiError(OFFLINE_MESSAGE, 0, true);
        throw error;
    }
    if (!response.ok) throw await exportErrorFromResponse(response);
    const blob = await response.blob();
    const filename =
        filenameFromDisposition(response.headers.get('Content-Disposition')) ?? `pesaje_${range.from}_${range.to}.xlsx`;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    return { filename, empty: response.headers.get('X-Export-Rows') === '0' };
}
