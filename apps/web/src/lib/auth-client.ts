import { createAuthClient } from 'better-auth/react';
import { twoFactorClient, usernameClient, adminClient, organizationClient } from 'better-auth/client/plugins';
import {
    ac,
    adminRole,
    basculaRole,
    comercialRole,
    memberRole,
    globalAc,
    superadminRole,
    clientRole,
    driverRole,
} from './access-control';
import { translateApiMessage } from './i18n-errors';
import { OFFLINE_MESSAGE } from './api-client';


function offlineResponse() {
    return new Response(JSON.stringify({ code: 'OFFLINE', message: OFFLINE_MESSAGE, status: 503 }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
    });
}

async function fetchOrOffline(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (method === 'GET') return fetch(input, init);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return offlineResponse();
    try {
        return await fetch(input, init);
    } catch (error) {
        if (error instanceof TypeError) return offlineResponse();
        throw error;
    }
}

async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const response = await fetchOrOffline(input, init);
    if (!response.ok) {
        try {
            const clone = response.clone();
            const body = (await clone.json()) as {
                code?: string;
                message?: string;
                status?: number;
            } & Record<string, unknown>;
            if (body && typeof body === 'object' && (body.message || body.code)) {
                const translated = translateApiMessage(body.message, {
                    code: body.code,
                    status: body.status ?? response.status,
                });
                if (translated !== body.message) {
                    return new Response(JSON.stringify({ ...body, message: translated }), {
                        status: response.status,
                        statusText: response.statusText,
                        headers: response.headers,
                    });
                }
            }
        } catch {
            // Respuesta no JSON o sin body: devolvemos la original tal cual.
        }
    }
    return response;
}

export const authClient = createAuthClient({
    baseURL: import.meta.env.VITE_API_URL,
    basePath: '/api/auth',
    fetchOptions: {
        credentials: 'include',
        customFetchImpl: authFetch,
    },
    plugins: [
        twoFactorClient({
            onTwoFactorRedirect() {
                window.location.href = '/verify-2fa';
            },
        }),
        usernameClient(),
        adminClient({ ac: globalAc, roles: { superadmin: superadminRole, client: clientRole, driver: driverRole } }),
        organizationClient({
            ac,
            roles: { admin: adminRole, member: memberRole, comercial: comercialRole, bascula: basculaRole },
            dynamicAccessControl: { enabled: true },
            schema: {
                organization: {
                    additionalFields: {
                        nit: { type: 'string', required: true, input: true },
                    },
                },
            },
        }),
    ],
});

export const { useSession, signIn, signUp, signOut } = authClient;
