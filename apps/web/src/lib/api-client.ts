// Thin fetch wrapper for our own NestJS endpoints (parameters, parameter-types,
// areas, members, roles) — unlike auth, these aren't better-auth routes, so
// there's no generated client for them. Parses the ApiResponseDto envelope
// every controller response is wrapped in.
type ApiEnvelope<T> = {
    success: boolean;
    statusCode: number;
    message?: string;
    data?: T;
    error?: string | string[];
    meta?: { warning?: string };
};

export class ApiError extends Error {
    readonly statusCode: number;

    constructor(message: string, statusCode: number) {
        super(message);
        this.name = 'ApiError';
        this.statusCode = statusCode;
    }
}

async function requestEnvelope<T>(path: string, init?: RequestInit): Promise<ApiEnvelope<T>> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}${path}`, {
        ...init,
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            ...init?.headers,
        },
    });

    const body = (await response.json()) as ApiEnvelope<T>;

    if (!response.ok || !body.success) {
        const message = Array.isArray(body.error) ? body.error.join(', ') : (body.error ?? body.message ?? 'Ocurrió un error.');
        throw new ApiError(message, body.statusCode ?? response.status);
    }

    return body;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const body = await requestEnvelope<T>(path, init);
    return body.data as T;
}

// multipart/form-data uploads (document attachments) — no Content-Type
// header here, the browser sets it (with the multipart boundary) from the
// FormData body itself.
async function requestForm<T>(
    path: string,
    formData: FormData,
    headers?: Record<string, string>,
): Promise<T> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}${path}`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: formData,
    });
    const body = (await response.json()) as ApiEnvelope<T>;
    if (!response.ok || !body.success) {
        const message = Array.isArray(body.error) ? body.error.join(', ') : (body.error ?? body.message ?? 'Ocurrió un error.');
        throw new ApiError(message, body.statusCode ?? response.status);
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
    patch: <T>(path: string, data?: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
    patchWithMeta: async <T>(path: string, data?: unknown) => {
        const body = await requestEnvelope<T>(path, { method: 'PATCH', body: JSON.stringify(data) });
        return { data: body.data as T, meta: body.meta };
    },
};
