import { useQuery } from '@tanstack/react-query';
import type { WeighingTripEvidence } from '@repo/shared';
import { apiClient, ApiError, OFFLINE_MESSAGE } from './api-client';
import { STALE } from './query-config';

export const collectionEvidenceKeys = {
    trip: (tripId: string) => ['weighing', 'trip-evidence', tripId] as const,
};

export function useTripEvidence(tripId: string | undefined, enabled: boolean) {
    return useQuery({
        queryKey: collectionEvidenceKeys.trip(tripId ?? ''),
        queryFn: () =>
            apiClient.get<WeighingTripEvidence[]>(`/api/weighings/trips/${encodeURIComponent(tripId ?? '')}/evidence`),
        enabled: enabled && !!tripId,
        staleTime: STALE.transactional,
    });
}

export function tripEvidencePhotoUrl(tripId: string, serviceId: string, photoId: string) {
    return `${import.meta.env.VITE_API_URL}/api/weighings/trips/${encodeURIComponent(tripId)}/evidence/${encodeURIComponent(serviceId)}/photos/${encodeURIComponent(photoId)}`;
}

export function portalEvidencePhotoUrl(requestId: string, photoId: string) {
    return `${import.meta.env.VITE_API_URL}/api/customer-portal/waste-requests/${encodeURIComponent(requestId)}/collection-evidence/photos/${encodeURIComponent(photoId)}`;
}

export function portalWeighingPhotoUrl(tripId: string, serviceId: string, photoId: string) {
    return `${import.meta.env.VITE_API_URL}/api/customer-portal/weighings/${encodeURIComponent(tripId)}/services/${encodeURIComponent(serviceId)}/photos/${encodeURIComponent(photoId)}`;
}

export function scheduleEvidencePhotoUrl(serviceId: string, photoId: string) {
    return `${import.meta.env.VITE_API_URL}/api/schedule/services/${encodeURIComponent(serviceId)}/collection/photos/${encodeURIComponent(photoId)}`;
}

const EXTENSION_BY_MIME: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

export function evidenceFilename(base: string, position: number, mimeType: string) {
    return `${base}-${position}.${EXTENSION_BY_MIME[mimeType] ?? 'jpg'}`;
}

export async function downloadEvidencePhoto(url: string, filename: string): Promise<void> {
    let response: Response;
    try {
        response = await fetch(url, { credentials: 'include' });
    } catch (error) {
        if (error instanceof TypeError) throw new ApiError(OFFLINE_MESSAGE, 0, true);
        throw error;
    }
    if (!response.ok) throw new ApiError('No se pudo descargar la evidencia.', response.status);
    const blobUrl = URL.createObjectURL(await response.blob());
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

const dateTimeFormatter = new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Bogota',
});

export function formatEvidenceDateTime(value: string): string {
    return dateTimeFormatter.format(new Date(value));
}
