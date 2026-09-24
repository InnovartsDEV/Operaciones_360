import { Suspense, lazy, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ChevronLeft, MapPin, Route as RouteIcon, Truck } from 'lucide-react';
import {
    driverServiceQueryOptions,
    formatServiceDate,
    formatTime,
    useCompleteDriverService,
    useStartDriverService,
} from '../../../lib/driver-portal';
import { ApiError } from '../../../lib/api-client';
import { CompleteServiceDialog } from '../../../components/driver-portal/CompleteServiceDialog';
import { DriverDestinationCard } from '../../../components/driver-portal/DriverDestinationCard';
import { ServiceStatusBadge } from '../../../components/driver-portal/ServiceStatus';
import { Alert, AlertDescription } from '../../../components/ui/alert';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../../components/pwa/OfflineOrSkeleton';

const DriverServiceMap = lazy(() =>
    import('../../../components/driver-portal/DriverServiceMap').then((m) => ({ default: m.DriverServiceMap })),
);

export const Route = createFileRoute('/conductor/servicios/$id')({
    component: DriverServiceDetailPage,
});

function DriverServiceDetailPage() {
    const { id } = Route.useParams();
    const [confirming, setConfirming] = useState(false);
    const { data: service, isPending, error } = useQuery(driverServiceQueryOptions(id));
    const complete = useCompleteDriverService(() => setConfirming(false));
    const start = useStartDriverService();

    const disposalSites = service?.disposalSites ?? [];

    return (
        <>
            <Link
                to="/conductor/hoy"
                className="-ml-1 flex w-fit items-center gap-1 rounded-md py-1 pr-2 text-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
                <ChevronLeft className="size-4" aria-hidden="true" />
                Hoy
            </Link>

            {error && !service && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar el servicio.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-4">
                        <Skeleton className="h-8 w-1/2" />
                        <Skeleton className="h-64 w-full rounded-xl" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {service && (
                <div className="flex flex-col gap-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex flex-col gap-1">
                            <h1 className="text-2xl font-semibold text-foreground">
                                {service.clientName ?? service.label ?? 'Servicio'}
                            </h1>
                            <p className="text-sm text-muted-foreground tabular-nums">
                                {[
                                    service.serviceNumber,
                                    formatServiceDate(service.serviceDate),
                                    service.pickupTime ? `${service.pickupTime} h` : null,
                                    service.sourceType === 'FIXED_ROUTE' ? 'Ruta fija' : 'Servicio puntual',
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </p>
                        </div>
                        <ServiceStatusBadge status={service.status} />
                    </div>

                    <section
                        aria-label="Recoger en"
                        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center"
                    >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                            <MapPin className="size-5" aria-hidden="true" />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="text-xs font-medium text-muted-foreground">Recoger en</span>
                            <p className="text-sm font-semibold text-foreground">
                                {service.clientName ?? service.label ?? 'Servicio'}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {service.address ??
                                    (service.lat === null ? 'Sin ubicación cargada' : 'Ver punto en el mapa')}
                            </p>
                        </div>
                    </section>

                    {disposalSites.length > 0 ? (
                        disposalSites.map((site) => <DriverDestinationCard key={site.id} site={site} />)
                    ) : (
                        <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
                            Este servicio no tiene un destino final asignado. Consulta con tu coordinación.
                        </p>
                    )}

                    {service.completedAt && (
                        <p className="text-xs text-muted-foreground">
                            Completado a las {formatTime(service.completedAt)}
                        </p>
                    )}

                    {service.fixedRouteId && (
                        <Link
                            to="/conductor/rutas/$id"
                            params={{ id: service.fixedRouteId }}
                            className="flex w-fit items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <RouteIcon className="size-4" aria-hidden="true" />
                            {service.fixedRouteName ?? 'Ver ruta'}
                        </Link>
                    )}

                    {service.lat !== null && service.lng !== null ? (
                        <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
                            <DriverServiceMap
                                lat={service.lat}
                                lng={service.lng}
                                label={service.clientName ?? service.label ?? 'Servicio'}
                                destinations={disposalSites}
                            />
                        </Suspense>
                    ) : (
                        <div className="flex h-40 items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground">
                            Sin ubicación cargada.
                        </div>
                    )}

                    {service.status === 'PROGRAMADO' && (
                        <Button
                            className="h-11 w-full sm:w-fit"
                            onClick={() => start.mutate(service.id)}
                            disabled={start.isPending}
                        >
                            <Truck />
                            Iniciar ruta
                        </Button>
                    )}
                    {service.status === 'EN_RUTA' && (
                        <Button
                            className="h-11 w-full sm:w-fit"
                            onClick={() => setConfirming(true)}
                            disabled={complete.isPending}
                        >
                            <CheckCircle2 />
                            Marcar completado
                        </Button>
                    )}
                </div>
            )}

            <CompleteServiceDialog
                service={confirming && service ? service : null}
                onOpenChange={(open) => !open && setConfirming(false)}
                onConfirm={() => service && complete.mutate(service.id)}
                isPending={complete.isPending}
            />
        </>
    );
}
