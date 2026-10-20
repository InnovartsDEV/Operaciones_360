import type { VehicleAvailability } from '@repo/shared';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { formatLoad } from './capacity';

export function VehicleAvailabilityPanel({
    availability,
    loading,
}: {
    availability: VehicleAvailability | undefined;
    loading: boolean;
}) {
    if (loading && !availability) {
        return (
            <div className="rounded-md border p-3 text-sm text-muted-foreground">Consultando disponibilidad…</div>
        );
    }
    if (!availability) return null;

    const unit = availability.maxCapacityUnit;
    const { maxCapacity, scheduledLoad, estimatedNewLoad, timeConflict } = availability;
    const totalLoad = scheduledLoad + estimatedNewLoad;
    const excess = maxCapacity === null ? 0 : totalLoad - maxCapacity;
    const remainingAfter = maxCapacity === null ? null : maxCapacity - totalLoad;
    const scheduledPercent = maxCapacity ? Math.min(100, (scheduledLoad / maxCapacity) * 100) : 0;
    const newPercent = maxCapacity ? Math.min(100 - scheduledPercent, (estimatedNewLoad / maxCapacity) * 100) : 0;
    const blocked = !availability.hasCapacity || !!timeConflict;

    return (
        <section
            aria-label="Disponibilidad del vehículo"
            className={cn(
                'flex flex-col gap-3 rounded-md border p-3 text-sm',
                blocked ? 'border-destructive/40 bg-destructive/5' : 'border-border',
            )}
        >
            <div className="flex items-center justify-between gap-2">
                <span className="font-medium">Disponibilidad ese día</span>
                {!availability.hasCapacity ? (
                    <Badge variant="destructive" className="font-normal">
                        <XCircle />
                        Sin cupo
                    </Badge>
                ) : timeConflict ? (
                    <Badge variant="destructive" className="font-normal">
                        <XCircle />
                        Choque de horario
                    </Badge>
                ) : (
                    <Badge
                        variant="outline"
                        className="border-transparent bg-emerald-500/10 font-normal text-emerald-700 dark:text-emerald-400"
                    >
                        <CheckCircle2 />
                        Disponible
                    </Badge>
                )}
            </div>

            {maxCapacity === null ? (
                <p className="text-muted-foreground">
                    Este vehículo no tiene capacidad configurada; no se puede validar si la carga cabe.
                </p>
            ) : (
                <div className="flex flex-col gap-2">
                    <div
                        className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
                        role="img"
                        aria-label={`Ocupación: ${formatLoad(totalLoad, unit)} de ${formatLoad(maxCapacity, unit)}`}
                    >
                        <div className="h-full bg-muted-foreground/50" style={{ width: `${scheduledPercent}%` }} />
                        <div
                            className={cn('h-full', excess > 0 ? 'bg-destructive' : 'bg-primary')}
                            style={{ width: `${newPercent}%` }}
                        />
                    </div>
                    <dl className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                            <dt className="text-muted-foreground">Ya programado</dt>
                            <dd className="font-medium">{formatLoad(scheduledLoad, unit)}</dd>
                        </div>
                        <div>
                            <dt className="text-muted-foreground">Esta solicitud</dt>
                            <dd className="font-medium">{formatLoad(estimatedNewLoad, unit)}</dd>
                        </div>
                        <div>
                            <dt className="text-muted-foreground">Capacidad</dt>
                            <dd className="font-medium">{formatLoad(maxCapacity, unit)}</dd>
                        </div>
                    </dl>
                    <p className={cn('text-xs font-medium', excess > 0 ? 'text-destructive' : 'text-muted-foreground')}>
                        {excess > 0
                            ? `Excede la capacidad por ${formatLoad(excess, unit)}. Elige otro vehículo o fecha.`
                            : `Después de programar quedan ${formatLoad(remainingAfter ?? 0, unit)}.`}
                    </p>
                </div>
            )}

            {timeConflict && (
                <p className="flex items-start gap-1.5 text-xs font-medium text-destructive">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    El vehículo ya tiene {timeConflict.label} a las {timeConflict.pickupTime}. Elige otra hora o
                    vehículo.
                </p>
            )}

            <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">
                    {availability.existingServices.length === 0
                        ? 'El vehículo no tiene otros servicios ese día.'
                        : 'Servicios del vehículo ese día'}
                </span>
                {availability.existingServices.length > 0 && (
                    <ul className="flex flex-col gap-1">
                        {availability.existingServices.map((service) => (
                            <li key={service.id} className="flex items-center justify-between gap-2 text-xs">
                                <span className="flex min-w-0 items-center gap-2">
                                    <span className="w-11 shrink-0 font-mono text-muted-foreground">
                                        {service.pickupTime ?? '—'}
                                    </span>
                                    <Badge variant="outline" className="shrink-0 font-normal">
                                        {service.source === 'AD_HOC' ? 'Exclusivo' : 'En ruta'}
                                    </Badge>
                                    <span className="truncate">{service.label}</span>
                                </span>
                                <span className="shrink-0 text-muted-foreground">
                                    {service.estimatedLoad > 0
                                        ? formatLoad(service.estimatedLoad, unit)
                                        : 'Sin carga estimada'}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </section>
    );
}
