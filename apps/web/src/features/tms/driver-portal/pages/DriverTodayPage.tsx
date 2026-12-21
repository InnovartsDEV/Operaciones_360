import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { DriverServiceItem } from '@repo/shared';
import { AlertCircle, CalendarCheck } from 'lucide-react';
import { distanceTo, driverTodayQueryOptions, splitTodayServices, useDriverDisposal, useDriverPosition } from '../lib/driver-portal';
import { useDriverTerms } from '../lib/driver-terms';
import { ApiError } from '../../../../lib/api-client';
import { DriverServiceCard } from '../components/DriverServiceCard';
import { DriverDisposalBanner } from '../components/DriverDisposalBanner';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Skeleton } from '../../../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';

function useScheduleReceivedToast(services: DriverServiceItem[] | undefined) {
    useEffect(() => {
        if (!services || services.length === 0) return;
        const key = `driver-schedule-ack:${services[0].serviceDate}`;
        try {
            if (localStorage.getItem(key)) return;
            localStorage.setItem(key, '1');
        } catch {
            return;
        }
        toast.success('Programación de hoy recibida', {
            description: `${services.length} ${services.length === 1 ? 'servicio asignado' : 'servicios asignados'}.`,
        });
    }, [services]);
}

export function DriverTodayPage() {
    const { data: services, isPending, error } = useQuery(driverTodayQueryOptions());
    const position = useDriverPosition();
    const terms = useDriverTerms();
    const { data: disposal } = useDriverDisposal(terms.weighingEnabled);
    useScheduleReceivedToast(services);

    const { next, upcoming, completed } = splitTodayServices(services ?? []);

    return (
        <>
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">Servicios de hoy</h1>
                <p className="text-sm text-muted-foreground">
                    {services
                        ? `${completed.length} de ${services.length} completados`
                        : terms.wasteEnabled
                          ? 'Tus recolecciones programadas para hoy.'
                          : 'Tus servicios programados para hoy.'}
                </p>
            </div>

            {error && !services && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar tus servicios.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-3">
                        <Skeleton className="h-40 w-full rounded-xl" />
                        <Skeleton className="h-28 w-full rounded-xl" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {terms.weighingEnabled && disposal && disposal.status !== 'NONE' && (
                <DriverDisposalBanner disposal={disposal} />
            )}

            {services && services.length === 0 && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
                    <CalendarCheck className="size-8 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm text-muted-foreground">No hay servicios programados para tu vehículo hoy.</p>
                </div>
            )}

            {next && (
                <section aria-labelledby="next-title" className="flex flex-col gap-3">
                    <h2 id="next-title" className="text-sm font-semibold text-muted-foreground">
                        Próximo servicio
                    </h2>
                    <DriverServiceCard service={next} variant="featured" distanceKm={distanceTo(position, next)} />
                </section>
            )}

            {upcoming.length > 0 && (
                <section aria-labelledby="upcoming-title" className="flex flex-col gap-3">
                    <h2 id="upcoming-title" className="text-sm font-semibold text-muted-foreground">
                        Siguientes
                    </h2>
                    <div className="grid gap-3 md:grid-cols-2">
                        {upcoming.map((service) => (
                            <DriverServiceCard
                                key={service.id}
                                service={service}
                                distanceKm={distanceTo(position, service)}
                            />
                        ))}
                    </div>
                </section>
            )}

            {completed.length > 0 && (
                <section aria-labelledby="done-title" className="flex flex-col gap-3">
                    <h2 id="done-title" className="text-sm font-semibold text-muted-foreground">
                        Completados
                    </h2>
                    <div className="grid gap-3 md:grid-cols-2">
                        {completed.map((service) => (
                            <DriverServiceCard key={service.id} service={service} variant="completed" />
                        ))}
                    </div>
                </section>
            )}
        </>
    );
}
