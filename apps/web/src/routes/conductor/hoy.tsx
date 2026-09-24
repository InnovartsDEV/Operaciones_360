import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { DriverServiceItem } from '@repo/shared';
import { AlertCircle, CalendarCheck, CheckCircle2 } from 'lucide-react';
import { useCompleteDriverService, driverTodayQueryOptions } from '../../lib/driver-portal';
import { ApiError } from '../../lib/api-client';
import { DriverServiceCard } from '../../components/driver-portal/DriverServiceCard';
import { CompleteServiceDialog } from '../../components/driver-portal/CompleteServiceDialog';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Skeleton } from '../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/conductor/hoy')({
    component: DriverTodayPage,
});

function DriverTodayPage() {
    const [confirming, setConfirming] = useState<DriverServiceItem | null>(null);
    const { data: services, isPending, error } = useQuery(driverTodayQueryOptions());
    const complete = useCompleteDriverService(() => setConfirming(null));

    const pending = services?.filter((s) => s.status === 'PROGRAMADO') ?? [];
    const done = services?.filter((s) => s.status !== 'PROGRAMADO') ?? [];

    return (
        <>
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">Servicios de hoy</h1>
                <p className="text-sm text-muted-foreground">
                    {services
                        ? `${done.length} de ${services.length} completados`
                        : 'Tus recolecciones programadas para hoy.'}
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
                        <Skeleton className="h-28 w-full rounded-xl" />
                        <Skeleton className="h-28 w-full rounded-xl" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {services && services.length === 0 && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
                    <CalendarCheck className="size-8 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm text-muted-foreground">No tienes servicios asignados para hoy.</p>
                </div>
            )}

            {pending.length > 0 && (
                <section aria-label="Pendientes" className="grid gap-3 md:grid-cols-2">
                    {pending.map((service) => (
                        <DriverServiceCard
                            key={service.id}
                            service={service}
                            action={
                                <Button
                                    className="h-11 w-full"
                                    onClick={(event) => {
                                        event.preventDefault();
                                        setConfirming(service);
                                    }}
                                    disabled={complete.isPending}
                                >
                                    <CheckCircle2 />
                                    Marcar completado
                                </Button>
                            }
                        />
                    ))}
                </section>
            )}

            {done.length > 0 && (
                <section aria-labelledby="done-title" className="flex flex-col gap-3">
                    <h2 id="done-title" className="text-sm font-semibold text-muted-foreground">
                        Completados
                    </h2>
                    <div className="grid gap-3 md:grid-cols-2">
                        {done.map((service) => (
                            <DriverServiceCard key={service.id} service={service} />
                        ))}
                    </div>
                </section>
            )}

            <CompleteServiceDialog
                service={confirming}
                onOpenChange={(open) => !open && setConfirming(null)}
                onConfirm={() => confirming && complete.mutate(confirming.id)}
                isPending={complete.isPending}
            />
        </>
    );
}
