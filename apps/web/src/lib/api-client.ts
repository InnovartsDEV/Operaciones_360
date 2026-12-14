import type { AssignmentNotificationSummary } from '@repo/shared';
import { translateApiMessage, translateIssueList } from './i18n-errors';
import { clearPersistedQueryData } from './query-persister';

type ApiEnvelope<T> = {
    success: boolean;
    statusCode: number;
    message?: string;
    data?: T;
    error?: string | string[];
    meta?: { warning?: string; notification?: AssignmentNotificationSummary; contractWarnings?: string[] };
};

export class ApiError extends Error {
    readonly statusCode: number;
    readonly offline: boolean;

    constructor(message: string, statusCode: number, offline = false) {
        super(message);
        this.name = 'ApiError';
        this.statusCode = statusCode;
        this.offline = offline;
    }
}

export const OFFLINE_MESSAGE = 'Sin conexión a internet.';

export function isOfflineError(error: unknown): boolean {
    return error instanceof ApiError && error.offline;
}

async function fetchOrOffline(input: string, init: RequestInit): Promise<Response> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new ApiError(OFFLINE_MESSAGE, 0, true);
    }
    try {
        return await fetch(input, init);
    } catch (error) {
        if (error instanceof TypeError) throw new ApiError(OFFLINE_MESSAGE, 0, true);
        throw error;
    }
}

function redirectToLoginOnSessionExpired(statusCode: number) {
    if (statusCode !== 401) return;
    if (window.location.pathname.startsWith('/login')) return;
    void clearPersistedQueryData().finally(() => {
        window.location.href = '/login';
    });
}

function resolveErrorMessage(envelope: ApiEnvelope<unknown>, fallbackStatus: number): string {
    const generic = /^(validation failed|bad request|invalid input)$/i.test(
        (envelope.message ?? '').trim(),
    );
    if (generic && Array.isArray(envelope.error) && envelope.error.length > 0) {
        return translateIssueList(envelope.error);
    }
    const raw = envelope.message
        ?? (Array.isArray(envelope.error) ? envelope.error.join(', ') : envelope.error);
    return translateApiMessage(raw, { status: envelope.statusCode ?? fallbackStatus });
}

async function requestEnvelope<T>(path: string, init?: RequestInit): Promise<ApiEnvelope<T>> {
    const response = await fetchOrOffline(`${import.meta.env.VITE_API_URL}${path}`, {
        ...init,
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            ...init?.headers,
        },
    });

    const body =
        response.status === 204
            ? ({ success: true, statusCode: 204 } as ApiEnvelope<T>)
            : ((await response.json()) as ApiEnvelope<T>);

    if (!response.ok || !body.success) {
        const message = resolveErrorMessage(body, response.status);
        const statusCode = body.statusCode ?? response.status;
        redirectToLoginOnSessionExpired(statusCode);
        throw new ApiError(message, statusCode);
    }

    return body;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const body = await requestEnvelope<T>(path, init);
    return body.data as T;
}

async function requestForm<T>(
    path: string,
    formData: FormData,
    headers?: Record<string, string>,
    method: 'POST' | 'PUT' = 'POST',
): Promise<T> {
    const response = await fetchOrOffline(`${import.meta.env.VITE_API_URL}${path}`, {
        method,
        credentials: 'include',
        headers,
        body: formData,
    });
    const body = (await response.json()) as ApiEnvelope<T>;
    if (!response.ok || !body.success) {
        const message = resolveErrorMessage(body, response.status);
        const statusCode = body.statusCode ?? response.status;
        redirectToLoginOnSessionExpired(statusCode);
        throw new ApiError(message, statusCode);
    }
    return body.data as T;
}

export const apiClient = {
    get: <T>(path: string) => request<T>(path),
    post: <T>(path: string, data?: unknown, headers?: Record<string, string>) =>
        request<T>(path, {
            method: 'POST',
            body: JSON.stringify(data),
            headers,
        }),
    postForm: <T>(path: string, formData: FormData, headers?: Record<string, string>) =>
        requestForm<T>(path, formData, headers),
    putForm: <T>(path: string, formData: FormData) => requestForm<T>(path, formData, undefined, 'PUT'),
    patch: <T>(path: string, data?: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(data) }),
    put: <T>(path: string, data?: unknown) => request<T>(path, { method: 'PUT', body: JSON.stringify(data) }),
    delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
    patchWithMeta: async <T>(path: string, data?: unknown) => {
        const body = await requestEnvelope<T>(path, { method: 'PATCH', body: JSON.stringify(data) });
        return { data: body.data as T, meta: body.meta };
    },
    postWithMeta: async <T>(path: string, data?: unknown) => {
        const body = await requestEnvelope<T>(path, { method: 'POST', body: JSON.stringify(data) });
        return { data: body.data as T, meta: body.meta };
    },
    deleteWithMeta: async <T>(path: string) => {
        const body = await requestEnvelope<T>(path, { method: 'DELETE' });
        return { data: body.data as T, meta: body.meta };
    },
};
