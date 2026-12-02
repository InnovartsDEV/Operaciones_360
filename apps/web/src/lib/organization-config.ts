import { queryOptions } from '@tanstack/react-query';
import type { FleetSettings, OrganizationModuleCode, OrganizationModules } from '@repo/shared';
import { apiClient } from './api-client';

export const MODULE_OPTIONS: { code: OrganizationModuleCode; description: string; required?: boolean }[] = [
    {
        code: 'TMS_CORE',
        description: 'Clientes, tarifas, flota, rutas y programación. Siempre está activo.',
        required: true,
    },
    { code: 'WEIGHING', description: 'Básculas, pesajes y tiquetes.' },
    { code: 'WASTE', description: 'Solicitudes de residuos, propuestas de entrega, tratamientos y reportes.' },
    { code: 'CUSTOMER_PORTAL', description: 'Invitar clientes y darles acceso a su propio portal.' },
];

export const FLEET_OPTIONS: { key: keyof FleetSettings; label: string; description: string }[] = [
    {
        key: 'requiresPlate',
        label: 'Placa',
        description: 'Si no es obligatoria, se pueden registrar equipos con código interno.',
    },
    {
        key: 'requiresAxleConfiguration',
        label: 'Configuración de ejes',
        description: 'Define el peso máximo con el que se calcula la capacidad.',
    },
    { key: 'requiresTareWeight', label: 'Tara', description: 'Peso del vehículo vacío.' },
];

export type OrganizationConfig = {
    modules: OrganizationModuleCode[];
    fleet: FleetSettings;
};

export function organizationConfigQueryOptions(organizationId: string) {
    return queryOptions({
        queryKey: ['admin-organization-config', organizationId] as const,
        queryFn: async (): Promise<OrganizationConfig> => {
            const base = `/api/admin/organizations/${organizationId}`;
            const [{ modules }, fleet] = await Promise.all([
                apiClient.get<OrganizationModules>(`${base}/modules`),
                apiClient.get<FleetSettings>(`${base}/fleet-settings`),
            ]);
            return { modules, fleet };
        },
    });
}
