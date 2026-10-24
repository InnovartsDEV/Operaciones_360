import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { apiClient, type ApiError } from '../../lib/api-client';
import type { ClientPortalOrganization } from '../../lib/portal';
import { ClientDeliveriesSection } from '../../components/client-deliveries/ClientDeliveriesSection';
import { useDeliveryProposals } from '../../components/client-deliveries/client-deliveries-api';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { isServiceOverdue, usePortalServices } from '../../lib/portal-services';
import { PortalServicesTable } from '../../components/portal/PortalServicesTable';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Skeleton } from '../../components/ui/skeleton';

export const Route = createFileRoute('/portal/servicios/')({
    component: PortalServicesPage,
});

function PortalServicesPage() {
    const [selectedOrganizationId, setSelectedOrganizationId] = useState<string | null>(null);
    const organizationsQuery = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/client-portal/organizations'),
    });
    const organizations = organizationsQuery.data;
    const organization =
        organizations?.find((item) => item.organizationId === selectedOrganizationId) ?? organizations?.[0];
    const proposals = useDeliveryProposals(organization?.organizationId ?? '', !!organization);
    const active = usePortalServices('activos');
    const done = usePortalServices('realizados');

    const isPending = active.isPending || done.isPending;
    const error = active.error ?? done.error;
    const services = [...(active.data ?? []), ...(done.data ?? [])];
    const overdue = services.filter(isServiceOverdue).length;

    return (
        <div className="mx-auto flex w-full flex-col gap-5">
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">Mis servicios</h1>
                <p className="text-sm text-muted-foreground">
                    {isPending
                        ? 'Servicios programados de tus solicitudes y rutas fijas.'
                        : `${active.data?.length ?? 0} activos · ${overdue} atrasados · ${done.data?.length ?? 0} realizados en los últimos 90 días`}
                </p>
            </div>

            {organizations && organizations.length > 1 && organization && (
                <Select value={organization.organizationId} onValueChange={setSelectedOrganizationId}>
                    <SelectTrigger className="w-full sm:w-64" aria-label="Organización">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {organizations.map((item) => (
                            <SelectItem key={item.organizationId} value={item.organizationId}>
                                {item.organizationName}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}

            {organization && <ClientDeliveriesSection key={organization.organizationId} organizationId={organization.organizationId} />}

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar tus servicios.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending ? (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-3">
                        <Skeleton className="h-20 w-full rounded-lg" />
                        <Skeleton className="h-20 w-full rounded-lg" />
                        <Skeleton className="h-20 w-full rounded-lg" />
                    </div>
                </OfflineOrSkeleton>
            ) : (
                <PortalServicesTable
                    services={services}
                    organizationId={organization?.organizationId}
                    proposals={proposals.data}
                />
            )}
        </div>
    );
}
