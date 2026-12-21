import { Suspense, lazy, useState, type ReactNode } from 'react';
import { Link, getRouteApi } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { DriverRouteDetail, DriverRouteStopExclusion } from '@repo/shared';
import { AlertCircle, ChevronLeft, MapPin, MapPinOff, Play, Truck } from 'lucide-react';
import { driverRouteQueryOptions, formatTime } from '../lib/driver-portal';
import { useDriverTerms } from '../lib/driver-terms';
import { ApiError } from '../../../../lib/api-client';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Badge } from '../../../../components/ui/badge';
import { ServiceStatusBadge } from '../components/ServiceStatus';
import { DriverDestinationCard } from '../components/DriverDestinationCard';
import { StartRouteDialog } from '../components/StartRouteDialog';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';

const routeApi = getRouteApi('/conductor/rutas/$id');

const DriverRouteMap = lazy(() =>
    import('../components/DriverRouteMap').then((m) => ({ default: m.DriverRouteMap })),
);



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

function formatShortDate(isoDate: string) {
    const [year, month, day] = isoDate.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
}

function exclusionBadge(exclusion: DriverRouteStopExclusion) {
    return exclusion.rescheduledTo || /^reprogramad/i.test(exclusion.reason ?? '') ? 'Reprogramada' : 'Sin servicio hoy';
}

function exclusionDetail(exclusion: DriverRouteStopExclusion) {
    if (exclusion.rescheduledTo) return `Reprogramada al ${formatShortDate(exclusion.rescheduledTo)}`;
    return exclusion.reason;
}

function canStartToday(route: DriverRouteDetail) {
    if (route.departure) return false;
    return route.stops.some((stop) => stop.todayScheduledServiceId && stop.todayStatus !== 'CANCELADO');
}

function RouteDepartureBanner({ route, onStart }: { route: DriverRouteDetail; onStart: () => void }) {
    if (route.departure) {
        const noLocation = route.departure.lat === null || route.departure.lng === null;
        return (
            <section
                aria-label="Salida de la ruta"
                className="flex flex-col gap-1 rounded-xl border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-950/50"
            >
                <p className="flex items-center gap-2 text-sm font-semibold text-green-800 dark:text-green-300">
                    <Truck className="size-4" aria-hidden="true" />
                    Ruta iniciada a las {formatTime(route.departure.departedAt)}
                </p>
                {noLocation && (
                    <p className="flex items-center gap-1.5 text-xs text-green-800/80 dark:text-green-300/80">
                        <MapPinOff className="size-3.5" aria-hidden="true" />
                        No se pudo registrar la ubicación exacta de salida.
                    </p>
                )}
            </section>
        );
    }
    if (!canStartToday(route)) return null;
    return (
        <section
            aria-label="Iniciar ruta"
            className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
            <div className="flex flex-col gap-0.5">
                <p className="text-sm font-semibold text-foreground">Esta ruta sale hoy</p>
                <p className="text-xs text-muted-foreground">
                    Confirma la tripulación y la revisión del vehículo para iniciar.
                </p>
            </div>
            <Button className="h-12 w-full text-base sm:h-10 sm:w-fit sm:text-sm" onClick={onStart}>
                <Play aria-hidden="true" />
                Iniciar ruta
            </Button>
        </section>
    );
}

export function DriverRouteDetailPage() {
    const { id } = routeApi.useParams();
    const { data: route, isPending, error } = useQuery(driverRouteQueryOptions(id));
    const [starting, setStarting] = useState(false);
    const terms = useDriverTerms();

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

                    <RouteDepartureBanner route={route} onStart={() => setStarting(true)} />

                    {terms.weighingEnabled &&
                        (route.disposalSite ? (
                            <DriverDestinationCard site={route.disposalSite} title="Destino final de la ruta" />
                        ) : (
                            <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
                                Esta ruta no tiene un destino final asignado. Consulta con tu coordinación.
                            </p>
                        ))}

                    <div className="flex flex-col gap-5 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-start md:gap-6">
                        <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
                            <DriverRouteMap
                                route={route}
                                className="h-72 md:h-[28rem]"
                                showDisposalSite={terms.weighingEnabled}
                            />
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
                                            {stop.todayExclusion && exclusionDetail(stop.todayExclusion) && (
                                                <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                                                    {exclusionDetail(stop.todayExclusion)}
                                                </p>
                                            )}
                                        </div>
                                        {stop.todayExclusion && (
                                            <Badge
                                                variant="outline"
                                                className="shrink-0 border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300"
                                            >
                                                {exclusionBadge(stop.todayExclusion)}
                                            </Badge>
                                        )}
                                        {stop.todayStatus && stop.todayStatus !== 'CANCELADO' && (
                                            <ServiceStatusBadge status={stop.todayStatus} />
                                        )}
                                    </StopRow>
                                </li>
                            ))}
                        </ol>
                    </div>
                </div>
            )}

            {route && <StartRouteDialog route={route} open={starting} onOpenChange={setStarting} />}
        </>
    );
}
