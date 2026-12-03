import { queryOptions } from '@tanstack/react-query';
import type { OrganizationModuleCode, OrganizationModules } from '@repo/shared';
import { apiClient } from './api-client';

export const MODULE_OPTIONS: { code: OrganizationModuleCode; description: string; required?: boolean }[] = [
    {
        code: 'TMS_CORE',
        description: 'Clientes, solicitudes, tarifas, flota, rutas y programación. Siempre está activo.',
        required: true,
    },
    { code: 'WEIGHING', description: 'Básculas, pesajes y tiquetes. Pide ejes y tara en los vehículos.' },
    {
        code: 'WASTE',
        description:
            'Datos de residuos en las solicitudes (tratamiento, celda, generadores, NUAP), propuestas de entrega y reportes.',
    },
    { code: 'CUSTOMER_PORTAL', description: 'Invitar clientes y darles acceso a su propio portal.' },
];

export type OrganizationConfig = {
    modules: OrganizationModuleCode[];
};

export function organizationConfigQueryOptions(organizationId: string) {
    return queryOptions({
        queryKey: ['admin-organization-config', organizationId] as const,
        queryFn: async (): Promise<OrganizationConfig> => {
            const { modules } = await apiClient.get<OrganizationModules>(
                `/api/admin/organizations/${organizationId}/modules`,
            );
            return { modules };
        },
    });
}
