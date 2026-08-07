import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { WasteRequest, WasteRequestStatus } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { requireClientSession } from '../lib/route-guards';
import { apiClient, ApiError } from '../lib/api-client';
import { PortalLayout } from '../components/PortalLayout';
import { Badge } from '../components/ui/badge';
import { Card } from '../components/ui/card';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';

export const Route = createFileRoute('/portal')({
    beforeLoad: async ({ context }) => {
        await requireClientSession(context.queryClient);
    },
    component: PortalListPage,
});

export const PORTAL_STATUS_LABEL: Record<WasteRequestStatus, string> = {
    PENDIENTE: 'Pendiente',
    PROGRAMADA: 'Programada',
    PENDIENTE_VALIDACION_CARTERA: 'Pendiente validación cartera',
    RETENIDA_CARTERA: 'Retenida por cartera',
    PENDIENTE_VALIDACION_CLIENTE: 'Pendiente validación de cliente',
    PENDIENTE_COTIZACION: 'Pendiente cotización',
    COTIZADA: 'Cotizada',
    ACEPTADA_CLIENTE: 'Aceptada',
    RECHAZADA_CLIENTE: 'Rechazada',
};

export const PORTAL_STATUS_VARIANT: Record<
    WasteRequestStatus,
    'secondary' | 'default' | 'outline' | 'destructive'
> = {
    PENDIENTE: 'secondary',
    PROGRAMADA: 'default',
    PENDIENTE_VALIDACION_CARTERA: 'outline',
    RETENIDA_CARTERA: 'destructive',
    PENDIENTE_VALIDACION_CLIENTE: 'outline',
    PENDIENTE_COTIZACION: 'secondary',
    COTIZADA: 'default',
    ACEPTADA_CLIENTE: 'default',
    RECHAZADA_CLIENTE: 'destructive',
};

function PortalListPage() {
    const { data, isPending, error } = useQuery({
        queryKey: ['client-portal-waste-requests'],
        queryFn: () => apiClient.get<WasteRequest[]>('/api/client-portal/waste-requests'),
    });

    return (
        <PortalLayout title="Mis solicitudes">
            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar tus solicitudes.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-20 w-full" />
                </div>
            )}

            {!isPending && data?.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    Todavía no tienes solicitudes cotizadas.
                </p>
            )}

            <div className="flex flex-col gap-3">
                {data?.map((wr) => (
                    <Link key={wr.id} to="/portal/$id" params={{ id: wr.id }}>
                        <Card size="sm" className="gap-2 px-4 py-3 transition-colors hover:bg-muted">
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs text-muted-foreground">{wr.folio}</span>
                                <Badge variant={PORTAL_STATUS_VARIANT[wr.status]}>
                                    {PORTAL_STATUS_LABEL[wr.status]}
                                </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground">
                                {new Date(wr.submittedAt).toLocaleDateString('es-CO')}
                            </p>
                        </Card>
                    </Link>
                ))}
            </div>
        </PortalLayout>
    );
}
