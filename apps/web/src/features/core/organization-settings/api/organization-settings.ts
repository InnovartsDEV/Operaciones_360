import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    OrganizationSettingSection,
    OrganizationSettingsBySection,
    SequenceCounters,
    TicketSettings,
} from '@repo/shared';
import { ApiError, OFFLINE_MESSAGE, apiClient } from '../../../../lib/api-client';
import { translateApiMessage } from '../../../../lib/i18n-errors';
import { STALE } from '../../../../lib/query-config';

const SECTION_PATH: Record<OrganizationSettingSection, string> = {
    SEQUENCES: 'sequences',
    TICKET: 'ticket',
    DRIVER_APP: 'driver-app',
};

export const organizationSettingsQueryKey = (section: OrganizationSettingSection) =>
    ['organization-settings', section] as const;

export function organizationSettingsQueryOptions<K extends OrganizationSettingSection>(section: K) {
    return queryOptions({
        queryKey: organizationSettingsQueryKey(section),
        queryFn: () =>
            apiClient.get<OrganizationSettingsBySection[K]>(`/api/organization/settings/${SECTION_PATH[section]}`),
        staleTime: STALE.reference,
    });
}

export function useOrganizationSettings<K extends OrganizationSettingSection>(section: K) {
    return useQuery(organizationSettingsQueryOptions(section));
}

export function useSequenceCounters() {
    return useQuery({
        queryKey: ['organization-settings', 'sequence-counters'] as const,
        queryFn: () => apiClient.get<SequenceCounters>('/api/organization/settings/sequences/counters'),
    });
}

export function useUpdateOrganizationSettings<K extends OrganizationSettingSection>(section: K) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (config: OrganizationSettingsBySection[K]) =>
            apiClient.put<OrganizationSettingsBySection[K]>(
                `/api/organization/settings/${SECTION_PATH[section]}`,
                config,
            ),
        onSuccess: (next) => {
            queryClient.setQueryData(organizationSettingsQueryKey(section), next);
            if (section === 'SEQUENCES') {
                void queryClient.invalidateQueries({ queryKey: ['ticket-number-format'] });
                void queryClient.invalidateQueries({ queryKey: ['organization-settings', 'sequence-counters'] });
            }
        },
    });
}

const PREVIEW_ERROR_MESSAGE = 'No se pudo generar el tiquete de ejemplo.';

async function previewError(response: Response): Promise<ApiError> {
    try {
        const body = (await response.json()) as { message?: string; statusCode?: number };
        const message = translateApiMessage(body.message, { status: body.statusCode ?? response.status });
        return new ApiError(message || PREVIEW_ERROR_MESSAGE, body.statusCode ?? response.status);
    } catch {
        return new ApiError(PREVIEW_ERROR_MESSAGE, response.status);
    }
}

export async function previewTicketSettings(settings: TicketSettings): Promise<Blob> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new ApiError(OFFLINE_MESSAGE, 0, true);
    }
    let response: Response;
    try {
        response = await fetch(`${import.meta.env.VITE_API_URL}/api/organization/settings/ticket/preview`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(settings),
        });
    } catch (error) {
        if (error instanceof TypeError) throw new ApiError(OFFLINE_MESSAGE, 0, true);
        throw error;
    }
    if (!response.ok) throw await previewError(response);
    return response.blob();
}
