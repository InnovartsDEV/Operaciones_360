import { createFileRoute } from '@tanstack/react-router';
import { AlertCircle } from 'lucide-react';
import type { ApiError } from '../../lib/api-client';
import { isServiceOverdue, usePortalServices } from '../../lib/portal-services';
import { PortalServicesTable } from '../../components/portal/PortalServicesTable';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Skeleton } from '../../components/ui/skeleton';

export const Route = createFileRoute('/portal/servicios/')({
    component: PortalServicesPage,
});

function PortalServicesPage() {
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
                <PortalServicesTable services={services} />
            )}
        </div>
    );
}
