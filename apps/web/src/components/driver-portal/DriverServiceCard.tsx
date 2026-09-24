import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import type { DriverServiceItem } from '@repo/shared';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { formatServiceDate, formatTime } from '../../lib/driver-portal';
import { Badge } from '../ui/badge';

const STATUS_LABELS: Record<DriverServiceItem['status'], string> = {
    PROGRAMADO: 'Programado',
    EJECUTADO: 'Completado',
    CANCELADO: 'Cancelado',
};

export function DriverServiceCard({
    service,
    showDate,
    action,
}: {
    service: DriverServiceItem;
    showDate?: boolean;
    action?: ReactNode;
}) {
    const title = service.clientName ?? service.label ?? 'Servicio';
    const StatusIcon = service.status === 'EJECUTADO' ? CheckCircle2 : service.status === 'CANCELADO' ? XCircle : Clock;

    return (
        <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <Link
                to="/conductor/servicios/$id"
                params={{ id: service.id }}
                className="flex items-start justify-between gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                <div className="flex min-w-0 flex-col gap-0.5">
                    <h3 className="truncate text-sm font-semibold text-foreground">{title}</h3>
                    <p className="text-xs text-muted-foreground tabular-nums">
                        {[
                            service.serviceNumber,
                            showDate ? formatServiceDate(service.serviceDate) : null,
                            service.pickupTime ? `${service.pickupTime} h` : null,
                            service.sourceType === 'FIXED_ROUTE' ? 'Ruta fija' : 'Servicio puntual',
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </div>
                <Badge variant={service.status === 'EJECUTADO' ? 'default' : 'secondary'} className="shrink-0">
                    <StatusIcon aria-hidden="true" />
                    {STATUS_LABELS[service.status]}
                </Badge>
            </Link>
            {service.completedAt && (
                <p className="text-xs text-muted-foreground">Completado a las {formatTime(service.completedAt)}</p>
            )}
            {action}
        </article>
    );
}
