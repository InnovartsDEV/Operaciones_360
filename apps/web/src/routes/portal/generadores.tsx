import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { apiClient, type ApiError } from '../../lib/api-client';
import type { ClientPortalOrganization } from '../../lib/portal';
import { GeneratorsPanel } from '../../components/generators/GeneratorsPanel';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { Skeleton } from '../../components/ui/skeleton';

export const Route = createFileRoute('/portal/generadores')({
    component: PortalGeneratorsPage,
});

function PortalGeneratorsPage() {
    const [selectedOrganizationId, setSelectedOrganizationId] = useState<string | null>(null);
    const { data: organizations, isPending, error } = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/customer-portal/organizations'),
    });

    const organization =
        organizations?.find((item) => item.organizationId === selectedOrganizationId) ?? organizations?.[0];

    return (
        <div className="mx-auto flex w-full flex-col gap-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-semibold text-foreground">Mis generadores</h1>
                    <p className="text-sm text-muted-foreground">
                        Empresas o personas que generan los residuos que entregas. Los eliges al crear una solicitud.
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
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar tu información.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-3">
                        <Skeleton className="h-20 w-full rounded-lg" />
                        <Skeleton className="h-20 w-full rounded-lg" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {organization && (
                <GeneratorsPanel
                    key={organization.organizationId}
                    basePath={`/api/customer-portal/organizations/${encodeURIComponent(organization.organizationId)}/generators`}
                    canAdd
                    canRemove
                />
            )}
        </div>
    );
}
