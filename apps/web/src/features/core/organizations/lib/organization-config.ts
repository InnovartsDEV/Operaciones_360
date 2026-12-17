import { queryOptions } from '@tanstack/react-query';
import type { OrganizationModuleCode, OrganizationModules, OrganizationReadiness } from '@repo/shared';
import { apiClient } from '../../../../lib/api-client';

export const MODULE_OPTIONS: { code: OrganizationModuleCode; description: string; required?: boolean }[] = [
    {
        code: 'TMS_CORE',
        description: 'Clientes, productos, tarifas, flota, rutas y programación. Siempre está activo.',
        required: true,
    },
    { code: 'ORDERS', description: 'Solicitudes de los clientes: crearlas, editarlas y programarlas.' },
    {
        code: 'QUOTES',
        description:
            'Cotizar las solicitudes, generar cotización y contrato, y que el cliente las acepte. Activa también el portal de clientes. Sin este servicio, la solicitud se programa directo.',
    },
    {
        code: 'CREDIT_CHECK',
        description:
            'Revisar la cartera del cliente antes de avanzar la solicitud. Necesita Siesa conectado; sin él no se bloquea ninguna solicitud.',
    },
    { code: 'CUSTOMER_PORTAL', description: 'Invitar clientes y darles acceso a su propio portal.' },
    {
        code: 'RECEIVING',
        description: 'Propuestas de entrega del cliente y ventanas de recibo en planta.',
    },
    { code: 'WEIGHING', description: 'Básculas, pesajes y tiquetes. Pide ejes y tara en los vehículos.' },
    {
        code: 'WASTE',
        description: 'Datos de residuos en las solicitudes (tratamiento, celda, generadores, NUAP) y reportes.',
    },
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

export function organizationReadinessQueryOptions(organizationId: string, scope: 'admin' | 'active') {
    return queryOptions({
        queryKey: ['organization-readiness', scope, organizationId] as const,
        queryFn: () =>
            apiClient.get<OrganizationReadiness>(
                scope === 'admin'
                    ? `/api/admin/organizations/${organizationId}/readiness`
                    : '/api/organization/readiness',
            ),
    });
}
