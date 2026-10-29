import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { AxleConfiguration } from '@repo/shared';
import { apiClient } from './api-client';
import { STALE } from './query-config';
import { useParametersForType, WASTE_REQUEST_CATALOG_CODES } from './waste-request-catalogs';

export type AxleConfigurationPage = { items: AxleConfiguration[]; total: number };

export const axleConfigurationsQueryKey = ['axle-configurations'] as const;

export const AXLE_CONFIGURATIONS_ALL_PAGE_SIZE = 100;

export function axleConfigurationsPageQuery({
    vehicleTypeId,
    search,
    active,
    offset,
    pageSize,
}: {
    vehicleTypeId?: string;
    search: string;
    active?: boolean;
    offset: number;
    pageSize: number;
}) {
    const term = search.trim();
    return {
        queryKey: [
            ...axleConfigurationsQueryKey,
            'page',
            vehicleTypeId ?? 'all',
            term,
            active ?? 'all',
            offset,
            pageSize,
        ] as const,
        queryFn: () => {
            const params = new URLSearchParams({
                sort: 'designacion',
                limit: String(pageSize),
                offset: String(offset),
            });
            if (vehicleTypeId) params.set('vehicleTypeId', vehicleTypeId);
            if (active !== undefined) params.set('active', String(active));
            if (term) params.set('search', term);
            return apiClient.get<AxleConfigurationPage>(`/api/axle-configurations?${params.toString()}`);
        },
        staleTime: STALE.reference,
        placeholderData: keepPreviousData,
    };
}

export function useAxleConfigurations(options?: {
    vehicleTypeId?: string;
    search?: string;
    active?: boolean;
    enabled?: boolean;
}) {
    return useQuery({
        ...axleConfigurationsPageQuery({
            vehicleTypeId: options?.vehicleTypeId,
            search: options?.search ?? '',
            active: options?.active,
            offset: 0,
            pageSize: AXLE_CONFIGURATIONS_ALL_PAGE_SIZE,
        }),
        enabled: options?.enabled ?? true,
    });
}

export function useActiveAxleConfigurations(vehicleTypeId?: string, options?: { enabled?: boolean }) {
    return useAxleConfigurations({ vehicleTypeId, active: true, enabled: options?.enabled });
}

export function useVehicleTypeParameters() {
    return useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
}

const numberFormatter = new Intl.NumberFormat('es-CO');

export function formatAxleConfigurationLabel(
    config: Pick<AxleConfiguration, 'designacion' | 'numeroEjes' | 'pesoMaximoKg' | 'toleranciaPositivaPct'>,
): string {
    const ejes = config.numeroEjes === null ? 'Sin definir' : `${config.numeroEjes} ejes`;
    const peso = config.pesoMaximoKg === null ? 'Sin definir' : `${numberFormatter.format(config.pesoMaximoKg)} kg`;
    const tolerancia =
        config.toleranciaPositivaPct === null
            ? 'Sin definir'
            : `+${numberFormatter.format(config.toleranciaPositivaPct)}%`;
    return `${config.designacion} · ${ejes} · ${peso} (${tolerancia})`;
}
