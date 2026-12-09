import { ApiError, OFFLINE_MESSAGE } from '../../../../lib/api-client';

const BASE_URL = '/plantillas-api';

const NO_ACCESS_MESSAGE =
    'No tienes acceso al motor de plantillas. Pide que registren tu usuario en plantillas con el mismo correo.';
const UNAVAILABLE_MESSAGE =
    'El motor de plantillas no está disponible en este momento. Intenta de nuevo en unos minutos.';

type PlantillasEnvelope<T> = {
    success?: boolean;
    message?: string;
    data?: T;
    error?: string | string[];
    errores?: { campo?: string; mensaje?: string }[];
};

type PlantillasSession = {
    dependenciaActivaId: string | null;
};

async function send(path: string, init: RequestInit = {}): Promise<Response> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new ApiError(OFFLINE_MESSAGE, 0, true);
    }
    try {
        return await fetch(`${BASE_URL}${path}`, { ...init, credentials: 'include' });
    } catch (error) {
        if (error instanceof TypeError) throw new ApiError(UNAVAILABLE_MESSAGE, 0, true);
        throw error;
    }
}

async function toError(response: Response): Promise<ApiError> {
    if (response.status === 401 || response.status === 403) {
        return new ApiError(NO_ACCESS_MESSAGE, response.status);
    }
    let envelope: PlantillasEnvelope<{ errores?: { campo?: string; mensaje?: string }[] }> = {};
    try {
        envelope = (await response.json()) as typeof envelope;
    } catch {
        return new ApiError(UNAVAILABLE_MESSAGE, response.status);
    }
    const fieldErrors = envelope.errores ?? envelope.data?.errores ?? [];
    const detail = fieldErrors
        .map((e) => (e.campo ? `${e.campo}: ${e.mensaje ?? ''}` : (e.mensaje ?? '')))
        .filter(Boolean)
        .join('; ');
    if (response.status === 422) {
        return new ApiError(
            `Los datos no cumplen la plantilla${detail ? ` (${detail})` : ''}. Corrígelos e intenta de nuevo.`,
            422,
        );
    }
    if (response.status >= 500) {
        return new ApiError(UNAVAILABLE_MESSAGE, response.status);
    }
    const message =
        envelope.message ??
        (Array.isArray(envelope.error) ? envelope.error.join(', ') : envelope.error);
    return new ApiError(message || UNAVAILABLE_MESSAGE, response.status);
}

async function activeDependencyId(): Promise<string | null> {
    const response = await send('/auth/me');
    if (!response.ok) throw await toError(response);
    const envelope = (await response.json()) as PlantillasEnvelope<PlantillasSession>;
    return envelope.data?.dependenciaActivaId ?? null;
}

export async function previewTemplatePdfs(
    documents: { templateId: string; versionNumber: number; payload: Record<string, unknown> }[],
): Promise<Blob[]> {
    const dependencyId = await activeDependencyId();
    return Promise.all(
        documents.map(async (document) => {
            const response = await send(
                `/plantillas/${encodeURIComponent(document.templateId)}/versiones/${document.versionNumber}/preview-pdf`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(dependencyId ? { 'X-Dependencia-Id': dependencyId } : {}),
                    },
                    body: JSON.stringify({ payload: document.payload }),
                },
            );
            if (!response.ok) throw await toError(response);
            return response.blob();
        }),
    );
}
