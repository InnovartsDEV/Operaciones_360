import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { WasteRequest } from '@repo/shared';
import { AlertCircle, FileText, Inbox } from 'lucide-react';
import { apiClient, ApiError } from '../../lib/api-client';
import {
    needsClientResponse,
    portalCurrency,
    requestsSummaryLine,
    type ClientPortalOrganization,
    type WasteTypeNames,
} from '../../lib/portal';
import { PortalRequestBrowser } from '../../components/portal/PortalRequestBrowser';
import { NewRequestButton } from '../../components/portal/NewRequestButton';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Skeleton } from '../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/portal/')({
    component: PortalListPage,
});

function PortalListPage() {
    const { data, isPending, error } = useQuery({
        queryKey: ['client-portal-waste-requests'],
        queryFn: () => apiClient.get<WasteRequest[]>('/api/client-portal/waste-requests'),
    });

    const { data: wasteTypeNames } = useQuery({
        queryKey: ['client-portal-waste-type-names'],
        queryFn: () => apiClient.get<WasteTypeNames>('/api/client-portal/waste-type-names'),
    });

    const { data: organizations } = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/client-portal/organizations'),
    });

    const requests = data ?? [];
    const awaiting = requests.filter(needsClientResponse);

    return (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
            <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-semibold text-foreground">Mis solicitudes</h1>
                    <p className="text-sm text-muted-foreground">
                        {isPending
                            ? 'Consulta el estado de tus solicitudes de recolección.'
                            : requestsSummaryLine(requests)}
                    </p>
                </div>
                <NewRequestButton organizations={organizations} />
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar tus solicitudes.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-3">
                        <Skeleton className="h-20 w-full rounded-lg" />
                        <Skeleton className="h-20 w-full rounded-lg" />
                        <Skeleton className="h-20 w-full rounded-lg" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {!!awaiting.length && (
                <div className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/7 p-3.5">
                    <div className="flex items-start gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                            <FileText className="size-4" />
                        </span>
                        <div className="flex flex-col gap-0.5">
                            <p className="text-sm font-medium text-foreground">
                                {awaiting.length === 1
                                    ? 'Tu cotización está lista'
                                    : `Tienes ${awaiting.length} cotizaciones listas`}
                            </p>
                            <p className="text-[13px] text-muted-foreground">
                                {awaiting[0].folio} · responde para que programemos la recolección.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                        <span className="text-[22px] font-semibold text-foreground">
                            {awaiting[0].quotedValue !== null
                                ? portalCurrency.format(awaiting[0].quotedValue)
                                : ''}
                        </span>
                        <Button asChild>
                            <Link to="/portal/$id" params={{ id: awaiting[0].id }}>
                                Revisar
                            </Link>
                        </Button>
                    </div>
                </div>
            )}

            {!isPending && !!requests.length && (
                <PortalRequestBrowser requests={requests} wasteTypeNames={wasteTypeNames} />
            )}

            {!isPending && !requests.length && (
                <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border py-16 text-center">
                    <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                        <Inbox className="size-5 text-muted-foreground" />
                    </div>
                    <div className="flex flex-col gap-1">
                        <p className="text-sm font-medium text-foreground">Todavía no tienes solicitudes</p>
                        <p className="text-sm text-muted-foreground">
                            Cuando una de tus solicitudes sea cotizada, va a aparecer aquí.
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}