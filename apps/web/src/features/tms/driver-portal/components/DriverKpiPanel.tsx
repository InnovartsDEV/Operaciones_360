import { formatTime } from '@/lib/date-time';
import type { DriverDailyKpis } from '@repo/shared';
import { cn } from '../../../../lib/utils';
import { formatServiceDate } from '../lib/driver-portal';

export function DriverKpiPanel({ kpis, updatedAt }: { kpis: DriverDailyKpis; updatedAt: number }) {
    const pending = Math.max(kpis.assigned - kpis.completed, 0);

    return (
        <section aria-labelledby="driver-kpis-title" className="rounded-xl border border-border bg-card p-4 md:p-5">
            <div className="flex items-baseline justify-between gap-3">
                <h2 id="driver-kpis-title" className="text-sm font-semibold text-foreground">
                    Tu día · <span className="capitalize">{formatServiceDate(kpis.date)}</span>
                </h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                    Actualizado{' '}
                    {formatTime(updatedAt, {
                        hour: 'numeric',
                        minute: '2-digit',
                    })}
                </span>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 md:gap-4">
                <Metric
                    label="Servicios asignados"
                    value={kpis.assigned}
                    hint={pending ? `${pending} por completar` : 'Sin pendientes'}
                />
                <Metric
                    label="Cumplimiento"
                    value={`${kpis.compliancePct}%`}
                    hint={`${kpis.onTime} a tiempo`}
                    progress={kpis.compliancePct}
                    emphasis
                />
                <Metric label="Completados" value={kpis.completed} hint={`de ${kpis.assigned}`} />
                <Metric
                    label="Km recorridos"
                    value={kpis.kmTraveled.toLocaleString('es-CO', {
                        maximumFractionDigits: 1,
                    })}
                    hint="Estimados entre paradas"
                />
            </dl>
        </section>
    );
}

function Metric({
    label,
    value,
    hint,
    progress,
    emphasis,
}: {
    label: string;
    value: string | number;
    hint: string;
    progress?: number;
    emphasis?: boolean;
}) {
    return (
        <div
            className={cn(
                'flex flex-col gap-1 rounded-lg p-3',
                emphasis ? 'bg-primary/10 ring-1 ring-primary/25' : 'bg-muted/60',
            )}
        >
            <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-semibold leading-tight text-foreground tabular-nums">{value}</dd>
            {progress !== undefined && (
                <div
                    role="progressbar"
                    aria-label={label}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                    className="h-1.5 overflow-hidden rounded-full bg-primary/15"
                >
                    <div
                        className="h-full rounded-full bg-primary transition-[width]"
                        style={{ width: `${progress}%` }}
                    />
                </div>
            )}
            <dd className="text-xs text-muted-foreground">{hint}</dd>
        </div>
    );
}
