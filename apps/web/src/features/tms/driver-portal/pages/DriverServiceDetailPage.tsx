import { Suspense, lazy, useState } from 'react';
import { Link, getRouteApi } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { DriverDisposalSite } from '@repo/shared';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Info, MapPin, Route as RouteIcon, Truck } from 'lucide-react';
import { driverMeasurementUnitsQueryOptions, driverServiceQueryOptions, driverWasteTypesQueryOptions, FIXED_ROUTE_START_NOTICE, formatServiceDate, nextActionFor, useAdvanceDriverService } from '../lib/driver-portal';
import { useDriverTerms } from '../lib/driver-terms';
import { ApiError } from '../../../../lib/api-client';
import { CollectionRecordDialog } from '../components/CollectionRecordDialog';
import { DriverDestinationCard } from '../components/DriverDestinationCard';
import { ServiceOverdueBadge, ServiceStatusBadge, ServiceTimelineDetailed } from '../components/ServiceStatus';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';

const routeApi = getRouteApi('/conductor/servicios/$id');

const DriverServiceMap = lazy(() =>
    import('../components/DriverServiceMap').then((m) => ({ default: m.DriverServiceMap })),
);



export function DriverServiceDetailPage() {
    const { id } = routeApi.useParams();
    const [collecting, setCollecting] = useState(false);
    const { data: service, isPending, error } = useQuery(driverServiceQueryOptions(id));
    const prefetchCollectionCatalogs = service?.status === 'RECOLECTANDO';
    useQuery({ ...driverWasteTypesQueryOptions(id), enabled: prefetchCollectionCatalogs });
    useQuery({ ...driverMeasurementUnitsQueryOptions(), enabled: prefetchCollectionCatalogs });
    const terms = useDriverTerms();
    const advance = useAdvanceDriverService(terms);

    const delivery = service?.delivery ?? null;
    const deliverySite: DriverDisposalSite | null = delivery
        ? {
              id: 'entrega',
              name: 'Lugar de entrega',
              address: delivery.address,
              schedule: null,
              lat: delivery.lat,
              lng: delivery.lng,
          }
        : null;
    const disposalSites: DriverDisposalSite[] = terms.weighingEnabled
        ? (service?.disposalSites.length ?? 0) > 0
            ? (service?.disposalSites ?? [])
            : deliverySite
              ? [deliverySite]
              : []
        : deliverySite
          ? [deliverySite]
          : [];
    const nextAction = service ? nextActionFor(service, terms) : null;
    const kindLabel = service?.kind === 'DELIVERY' ? 'Entregar en' : 'Recoger en';
    const needsVehicleDeparture = service?.status === 'CONFIRMADO' && !service.vehicleDeparted;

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
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                            <ServiceOverdueBadge service={service} />
                            <ServiceStatusBadge status={service.status} />
                        </div>
                    </div>

                    <section
                        aria-label={kindLabel}
                        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center"
                    >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                            <MapPin className="size-5" aria-hidden="true" />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="text-xs font-medium text-muted-foreground">{kindLabel}</span>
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

                    <section
                        aria-label="Línea de tiempo"
                        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
                    >
                        <h2 className="text-sm font-semibold text-foreground">Línea de tiempo</h2>
                        <ServiceTimelineDetailed service={service} />
                    </section>

                    {service.status === 'EJECUTADO' && (
                        <Alert>
                            <CheckCircle2 />
                            <AlertDescription>
                                {terms.wasteEnabled
                                    ? 'Este servicio finalizó. La recolección quedó registrada y ya no admite más cambios.'
                                    : 'Este servicio finalizó. El registro quedó guardado y ya no admite más cambios.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {terms.weighingEnabled && service.status === 'PENDIENTE_INGRESO' && (
                        <Alert>
                            <Info />
                            <AlertDescription>
                                {terms.wasteEnabled
                                    ? 'La recolección quedó registrada. El servicio queda pendiente de ingreso a báscula en el sitio de disposición final.'
                                    : 'El servicio quedó registrado. Queda pendiente de ingreso a báscula en el sitio de disposición final.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {nextAction?.action === 'start-route' && (
                        <section
                            aria-label="Inicio de la ruta"
                            className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                            <p className="flex items-start gap-2 text-sm text-foreground">
                                <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                                {FIXED_ROUTE_START_NOTICE}
                            </p>
                            {service.fixedRouteId ? (
                                <Button asChild className="h-11 w-full sm:h-9 sm:w-fit">
                                    <Link to="/conductor/rutas/$id" params={{ id: service.fixedRouteId }}>
                                        Ir a la ruta
                                        <ChevronRight aria-hidden="true" />
                                    </Link>
                                </Button>
                            ) : (
                                <Button asChild variant="outline" className="h-11 w-full sm:h-9 sm:w-fit">
                                    <Link to="/conductor/rutas">
                                        {nextAction.label}
                                        <ChevronRight aria-hidden="true" />
                                    </Link>
                                </Button>
                            )}
                        </section>
                    )}

                    {needsVehicleDeparture && (
                        <section
                            aria-label="Salida del vehículo"
                            className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                            <p className="flex items-start gap-2 text-sm text-foreground">
                                <Truck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                                Confirma la salida del vehículo antes de iniciar ruta.
                            </p>
                            <Button asChild className="h-11 w-full sm:h-9 sm:w-fit">
                                <Link to="/conductor/vehiculo">
                                    Ir a Mi vehículo
                                    <ChevronRight aria-hidden="true" />
                                </Link>
                            </Button>
                        </section>
                    )}

                    {!needsVehicleDeparture &&
                        nextAction &&
                        nextAction.action !== 'start-route' &&
                        service.status !== 'CANCELADO' && (
                        <Button
                            className="h-11 w-full sm:w-fit"
                            disabled={nextAction.action === 'none' || advance.isBusy}
                            onClick={() =>
                                nextAction.action === 'collect'
                                    ? setCollecting(true)
                                    : void advance.advance(service)
                            }
                        >
                            {nextAction.label}
                        </Button>
                    )}
                </div>
            )}

            <CollectionRecordDialog
                service={collecting && service ? service : null}
                onOpenChange={(open) => !open && setCollecting(false)}
            />
        </>
    );
}
