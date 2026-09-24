import { Suspense, lazy, type ReactNode } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ChevronLeft, Clock, MapPin } from 'lucide-react';
import { driverRouteQueryOptions } from '../../../lib/driver-portal';
import { ApiError } from '../../../lib/api-client';
import { Alert, AlertDescription } from '../../../components/ui/alert';
import { Badge } from '../../../components/ui/badge';
import { DriverDestinationCard } from '../../../components/driver-portal/DriverDestinationCard';
import { Skeleton } from '../../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../../components/pwa/OfflineOrSkeleton';

const DriverRouteMap = lazy(() =>
    import('../../../components/driver-portal/DriverRouteMap').then((m) => ({ default: m.DriverRouteMap })),
);

export const Route = createFileRoute('/conductor/rutas/$id')({
    component: DriverRouteDetailPage,
});

const STOP_ROW_CLASS = 'flex items-start gap-3 rounded-lg border border-border bg-card p-3';

function StopRow({ serviceId, children }: { serviceId: string | null; children: ReactNode }) {
    if (!serviceId) return <div className={STOP_ROW_CLASS}>{children}</div>;
    return (
        <Link
            to="/conductor/servicios/$id"
            params={{ id: serviceId }}
            className={`${STOP_ROW_CLASS} transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring`}
        >
            {children}
        </Link>
    );
}

function DriverRouteDetailPage() {
    const { id } = Route.useParams();
    const { data: route, isPending, error } = useQuery(driverRouteQueryOptions(id));

    return (
        <>
            <Link
                to="/conductor/rutas"
                className="-ml-1 flex w-fit items-center gap-1 rounded-md py-1 pr-2 text-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
                <ChevronLeft className="size-4" aria-hidden="true" />
                Mis rutas
            </Link>

            {error && !route && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{(error as ApiError).message ?? 'No se pudo cargar la ruta.'}</AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-4">
                        <Skeleton className="h-8 w-1/2" />
                        <Skeleton className="h-72 w-full rounded-xl" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {route && (
                <div className="flex flex-col gap-5">
                    <div className="flex flex-col gap-1">
                        <h1 className="text-2xl font-semibold text-foreground">{route.name ?? 'Ruta sin nombre'}</h1>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                            <span>{route.weekdays.join(', ')}</span>
                            {route.zone && (
                                <span className="flex items-center gap-1">
                                    <MapPin className="size-3.5" aria-hidden="true" />
                                    {route.zone.name}
                                </span>
                            )}
                            {route.vehiclePlate && <span className="font-mono">{route.vehiclePlate}</span>}
                        </div>
                    </div>

                    {route.disposalSite ? (
                        <DriverDestinationCard site={route.disposalSite} title="Destino final de la ruta" />
                    ) : (
                        <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
                            Esta ruta no tiene un destino final asignado. Consulta con tu coordinación.
                        </p>
                    )}

                    <div className="flex flex-col gap-5 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-start md:gap-6">
                        <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
                            <DriverRouteMap route={route} className="h-72 md:h-[28rem]" />
                        </Suspense>

                        <ol className="flex flex-col gap-2">
                            {route.stops.map((stop, index) => (
                                <li key={stop.id}>
                                    <StopRow serviceId={stop.todayScheduledServiceId}>
                                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                                            {index + 1}
                                        </span>
                                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                            <p className="truncate text-sm font-medium text-foreground">
                                                {stop.clientName ?? stop.clientId}
                                            </p>
                                            <p className="truncate text-xs text-muted-foreground">
                                                {stop.address ??
                                                    (stop.locationSource === null
                                                        ? 'Sin ubicación'
                                                        : stop.locationSource === 'client_estimate'
                                                          ? 'Ubicación estimada'
                                                          : 'Ubicación registrada')}
                                            </p>
                                        </div>
                                        {stop.todayStatus === 'EJECUTADO' ? (
                                            <Badge className="shrink-0">
                                                <CheckCircle2 aria-hidden="true" />
                                                Completado
                                            </Badge>
                                        ) : stop.todayStatus === 'PROGRAMADO' ? (
                                            <Badge variant="secondary" className="shrink-0">
                                                <Clock aria-hidden="true" />
                                                Pendiente
                                            </Badge>
                                        ) : null}
                                    </StopRow>
                                </li>
                            ))}
                        </ol>
                    </div>
                </div>
            )}
        </>
    );
}
