import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { WASTE_REQUEST_STATUS_LABEL, WASTE_REQUEST_STATUS_VARIANT, type WasteRequest } from '@repo/shared';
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
                                <Badge variant={WASTE_REQUEST_STATUS_VARIANT[wr.status]}>
                                    {WASTE_REQUEST_STATUS_LABEL[wr.status]}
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
