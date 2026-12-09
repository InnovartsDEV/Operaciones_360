import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../../lib/api-client';
import { businessTerms } from '../../../../lib/business-terms';
import type { ClientPortalOrganization } from '../../../../lib/portal';

const WASTE_PORTAL_PHRASES = {
    siteIn: 'en el Parque Ambiental',
    siteTo: 'al Parque Ambiental',
    parkTo: 'al parque',
    reportItemHeader: 'Producto / Residuo',
    reportItemFilter: 'Residuo/producto',
    itemsDeclaredHint: 'Residuos declarados y la cantidad a tratar.',
    unloadingDescription: 'Tus residuos ingresaron a la planta y se están descargando en la celda de disposición.',
};

const GENERIC_PORTAL_PHRASES: typeof WASTE_PORTAL_PHRASES = {
    siteIn: 'en la planta',
    siteTo: 'a la planta',
    parkTo: 'a la planta',
    reportItemHeader: 'Producto',
    reportItemFilter: 'Producto',
    itemsDeclaredHint: 'Productos declarados y su cantidad.',
    unloadingDescription: 'Tus productos ingresaron a la planta y se están descargando.',
};

export function portalTerms(wasteEnabled: boolean) {
    return { ...businessTerms(wasteEnabled), ...(wasteEnabled ? WASTE_PORTAL_PHRASES : GENERIC_PORTAL_PHRASES) };
}

export type PortalTerms = ReturnType<typeof portalTerms>;

export const WASTE_PORTAL_TERMS = portalTerms(true);

export function usePortalTerms(organizationId?: string): PortalTerms {
    const { data } = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/customer-portal/organizations'),
    });
    const organization = organizationId ? data?.find((item) => item.organizationId === organizationId) : undefined;
    const wasteEnabled = organization
        ? organization.wasteEnabled !== false
        : (data === undefined || data.length === 0 || data.some((item) => item.wasteEnabled !== false));
    return useMemo(() => portalTerms(wasteEnabled), [wasteEnabled]);
}
