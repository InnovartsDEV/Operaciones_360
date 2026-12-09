import type { DisposalTripTicketStage } from '@repo/shared';
import { toast } from 'sonner';
import { ApiError, OFFLINE_MESSAGE } from '../../../../lib/api-client';
import { translateApiMessage } from '../../../../lib/i18n-errors';

const BLOB_URL_LIFETIME_MS = 5 * 60 * 1000;

const FALLBACK_ERROR_MESSAGE = 'No se pudo generar el tiquete.';

async function errorFromResponse(response: Response): Promise<ApiError> {
    try {
        const body = (await response.json()) as { message?: string; statusCode?: number };
        const message = translateApiMessage(body.message, { status: body.statusCode ?? response.status });
        return new ApiError(message || FALLBACK_ERROR_MESSAGE, body.statusCode ?? response.status);
    } catch {
        return new ApiError(FALLBACK_ERROR_MESSAGE, response.status);
    }
}

export async function fetchTicketPdf(tripId: string, stage: DisposalTripTicketStage): Promise<Blob> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new ApiError(OFFLINE_MESSAGE, 0, true);
    }
    let response: Response;
    try {
        response = await fetch(
            `${import.meta.env.VITE_API_URL}/api/weighings/trips/${encodeURIComponent(tripId)}/ticket?stage=${stage}`,
            { credentials: 'include' },
        );
    } catch (error) {
        if (error instanceof TypeError) throw new ApiError(OFFLINE_MESSAGE, 0, true);
        throw error;
    }
    if (!response.ok) throw await errorFromResponse(response);
    return response.blob();
}

function openBlobInNewTab(url: string): boolean {
    return window.open(url, '_blank') !== null;
}

export async function presentTicket(tripId: string, stage: DisposalTripTicketStage): Promise<void> {
    let url: string;
    try {
        const blob = await fetchTicketPdf(tripId, stage);
        url = URL.createObjectURL(blob);
    } catch (error) {
        toast.error((error as ApiError).message ?? FALLBACK_ERROR_MESSAGE, {
            action: { label: 'Reintentar tiquete', onClick: () => void presentTicket(tripId, stage) },
        });
        return;
    }
    window.setTimeout(() => URL.revokeObjectURL(url), BLOB_URL_LIFETIME_MS);
    if (openBlobInNewTab(url)) return;
    toast.info('El navegador bloqueó la ventana del tiquete.', {
        action: { label: 'Abrir tiquete', onClick: () => openBlobInNewTab(url) },
        duration: 15_000,
    });
}
