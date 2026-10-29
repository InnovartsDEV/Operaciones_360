import { useQuery } from '@tanstack/react-query';
import type { ClientFleetDriver, ClientFleetVehicle, DriverDocumentType, WasteRequestCatalogs } from '@repo/shared';
import { apiClient } from '@/lib/api-client';
import { STALE } from '@/lib/query-config';

export const CLIENT_DRIVER_DOCUMENT_TYPES: { value: DriverDocumentType; label: string }[] = [
    { value: 'CC', label: 'Cédula de ciudadanía' },
    { value: 'CE', label: 'Cédula de extranjería' },
    { value: 'TI', label: 'Tarjeta de identidad' },
    { value: 'PASAPORTE', label: 'Pasaporte' },
];

export type ClientFleetCatalogs = Pick<WasteRequestCatalogs, 'vehicleType' | 'axleConfiguration'>;

export const clientFleetKeys = {
    all: ['client-fleet'] as const,
    vehicles: (basePath: string) => ['client-fleet', basePath, 'vehicles'] as const,
    drivers: (basePath: string) => ['client-fleet', basePath, 'drivers'] as const,
    catalogs: (catalogsPath: string) => ['client-fleet', 'catalogs', catalogsPath] as const,
};

export function useClientFleetVehicles(basePath: string, enabled = true) {
    return useQuery({
        queryKey: clientFleetKeys.vehicles(basePath),
        queryFn: () => apiClient.get<ClientFleetVehicle[]>(`${basePath}/vehicles`),
        enabled,
    });
}

export function useClientFleetDrivers(basePath: string, enabled = true) {
    return useQuery({
        queryKey: clientFleetKeys.drivers(basePath),
        queryFn: () => apiClient.get<ClientFleetDriver[]>(`${basePath}/drivers`),
        enabled,
    });
}

export function useClientFleetCatalogs(catalogsPath: string, enabled = true) {
    return useQuery({
        queryKey: clientFleetKeys.catalogs(catalogsPath),
        queryFn: () => apiClient.get<ClientFleetCatalogs>(catalogsPath),
        staleTime: STALE.reference,
        enabled,
    });
}
