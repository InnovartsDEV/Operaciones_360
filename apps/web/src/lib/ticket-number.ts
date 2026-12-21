import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    DEFAULT_SEQUENCES_SETTINGS,
    formatSequenceCode,
    type SequenceFormat,
} from '@repo/shared';
import { apiClient } from './api-client';
import { authClient } from './auth-client';
import type { ClientPortalOrganization } from './portal';
import { STALE } from './query-config';

export function formatTicketNumber(format: SequenceFormat, value: number): string {
    return formatSequenceCode(format, value);
}

export function useTicketNumberFormatter(): (value: number) => string {
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;
    const { data } = useQuery({
        queryKey: ['ticket-number-format', organizationId],
        queryFn: () => apiClient.get<SequenceFormat>('/api/organization/settings/ticket-format'),
        enabled: !!organizationId,
        staleTime: STALE.reference,
    });
    const format = data ?? DEFAULT_SEQUENCES_SETTINGS.weighingTicket;
    return useCallback((value: number) => formatTicketNumber(format, value), [format]);
}

export function usePortalTicketNumberFormatter(organizationId?: string): (value: number) => string {
    const { data } = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/customer-portal/organizations'),
    });
    const organization = organizationId
        ? data?.find((item) => item.organizationId === organizationId)
        : data?.[0];
    const format = organization?.weighingTicketFormat ?? DEFAULT_SEQUENCES_SETTINGS.weighingTicket;
    return useCallback((value: number) => formatTicketNumber(format, value), [format]);
}
