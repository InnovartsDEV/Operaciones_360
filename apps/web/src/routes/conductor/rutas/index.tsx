import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, MapPin, Route as RouteIcon } from 'lucide-react';
import { driverRoutesQueryOptions, driverUpcomingQueryOptions } from '../../../lib/driver-portal';
import { ApiError } from '../../../lib/api-client';
import { Alert, AlertDescription } from '../../../components/ui/alert';
import { Badge } from '../../../components/ui/badge';
import { Skeleton } from '../../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../../components/pwa/OfflineOrSkeleton';
import { DriverServiceCard } from '../../../components/driver-portal/DriverServiceCard';

export const Route = createFileRoute('/conductor/rutas/')({
    component: DriverRoutesPage,
});

function DriverRoutesPage() {
    const { data: routes, isPending, error } = useQuery(driverRoutesQueryOptions());
    const { data: upcoming } = useQuery(driverUpcomingQueryOptions());

    return (
        <>
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">Rutas fijas</h1>
                <p className="text-sm text-muted-foreground">Rutas fijas y servicios que tienes asignados.</p>
            </div>

            {error && !routes && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar tus rutas.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-3">
                        <Skeleton className="h-24 w-full rounded-xl" />
                        <Skeleton className="h-24 w-full rounded-xl" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {routes && routes.length === 0 && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
                    <RouteIcon className="size-8 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm text-muted-foreground">No tienes rutas fijas asignadas.</p>
                </div>
            )}

            {routes && routes.length > 0 && (
                <div className="grid gap-3 md:grid-cols-2">
                    {routes.map((route) => (
                        <Link
                            key={route.id}
                            to="/conductor/rutas/$id"
                            params={{ id: route.id }}
                            className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <h3 className="truncate text-sm font-semibold text-foreground">
                                    {route.name ?? 'Ruta sin nombre'}
                                </h3>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    {route.startedToday && (
                                        <Badge className="border-transparent bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300">
                                            Iniciada
                                        </Badge>
                                    )}
                                    {route.runsToday && <Badge>Hoy</Badge>}
                                    {route.rescheduledToday && (
                                        <Badge
                                            variant="outline"
                                            className="border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300"
                                        >
                                            Reprogramada
                                        </Badge>
                                    )}
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                <span>{route.weekdays.join(', ')}</span>
                                {route.zone && (
                                    <span className="flex items-center gap-1">
                                        <MapPin className="size-3.5" aria-hidden="true" />
                                        {route.zone.name}
                                    </span>
                                )}
                                {route.vehiclePlate && <span className="font-mono">{route.vehiclePlate}</span>}
                                <span>
                                    {route.stopCount} {route.stopCount === 1 ? 'parada' : 'paradas'}
                                </span>
                            </div>
                        </Link>
                    ))}
                </div>
            )}

            {upcoming && upcoming.length > 0 && (
                <section className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                        <h2 className="text-lg font-semibold text-foreground">Servicios puntuales</h2>
                        <p className="text-sm text-muted-foreground">
                            Servicios fuera de ruta fija que tienes programados.
                        </p>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                        {upcoming.map((service) => (
                            <DriverServiceCard key={service.id} service={service} showDate />
                        ))}
                    </div>
                </section>
            )}
        </>
    );
}
