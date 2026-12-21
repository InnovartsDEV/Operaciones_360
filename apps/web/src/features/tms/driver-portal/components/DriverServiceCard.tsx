import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import type { DriverServiceItem } from '@repo/shared';
import { Clock, FileText, MapPin, Navigation, Route, Zap, type LucideIcon } from 'lucide-react';
import { formatServiceDate, formatTime } from '../lib/driver-portal';
import { cn } from '../../../../lib/utils';
import { Badge } from '../../../../components/ui/badge';
import { ServiceOverdueBadge, ServiceStatusBadge, ServiceTimeline } from './ServiceStatus';

const ORIGIN_META: Record<DriverServiceItem['origin'], { label: string; icon: LucideIcon; className: string }> = {
    FIXED_ROUTE: {
        label: 'Ruta fija',
        icon: Route,
        className: 'border-border bg-background text-foreground',
    },
    AD_HOC: {
        label: 'Puntual',
        icon: Zap,
        className: 'border-transparent bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300',
    },
    WASTE_REQUEST: {
        label: 'Solicitud',
        icon: FileText,
        className: 'border-transparent bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
    },
};

export function DriverServiceCard({
    service,
    showDate,
    action,
    variant = 'default',
    distanceKm,
}: {
    service: DriverServiceItem;
    showDate?: boolean;
    action?: ReactNode;
    variant?: 'default' | 'featured' | 'completed';
    distanceKm?: number | null;
}) {
    const title = service.clientName ?? service.label ?? 'Servicio';
    const kindLabel = service.kind === 'DELIVERY' ? 'Entregar en' : 'Recoger en';
    const slot = service.pickupTime;
    const originMeta = ORIGIN_META[service.origin];
    const OriginIcon = originMeta.icon;

    return (
        <article
            className={cn(
                'flex flex-col gap-3 rounded-xl border border-border bg-card p-4',
                variant === 'featured' && 'border-primary/60 shadow-sm ring-1 ring-primary/30',
                variant === 'completed' && 'opacity-60',
            )}
        >
            <Link
                to="/conductor/servicios/$id"
                params={{ id: service.id }}
                className="flex flex-col gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                        <h3
                            className={cn(
                                'truncate font-semibold text-foreground',
                                variant === 'featured' ? 'text-base' : 'text-sm',
                            )}
                        >
                            {title}
                        </h3>
                        <p className="text-xs text-muted-foreground tabular-nums">
                            {[
                                service.serviceNumber,
                                showDate ? formatServiceDate(service.serviceDate) : null,
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                        </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                        <Badge className={cn('shrink-0', originMeta.className)}>
                            <OriginIcon aria-hidden="true" />
                            {originMeta.label}
                        </Badge>
                        <ServiceOverdueBadge service={service} />
                        <ServiceStatusBadge status={service.status} />
                    </div>
                </div>

                {(service.address || slot || distanceKm != null) && (
                    <dl className="flex flex-col gap-1 text-xs text-muted-foreground">
                        {service.address && (
                            <div className="flex items-start gap-1.5">
                                <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                                <div className="min-w-0">
                                    <dt className="text-[11px] font-medium text-muted-foreground">{kindLabel}</dt>
                                    <dd className="line-clamp-2">{service.address}</dd>
                                </div>
                            </div>
                        )}
                        <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                            {slot && (
                                <div className="flex items-center gap-1.5">
                                    <Clock className="size-3.5" aria-hidden="true" />
                                    <dt className="sr-only">Ventana horaria</dt>
                                    <dd>{slot}</dd>
                                </div>
                            )}
                            {distanceKm != null && (
                                <div className="flex items-center gap-1.5">
                                    <Navigation className="size-3.5" aria-hidden="true" />
                                    <dt className="sr-only">Distancia</dt>
                                    <dd>{distanceKm.toFixed(1)} km</dd>
                                </div>
                            )}
                        </div>
                    </dl>
                )}

                {variant === 'featured' && <ServiceTimeline status={service.status} />}
            </Link>
            {service.completedAt && (
                <p className="text-xs text-muted-foreground">Completado a las {formatTime(service.completedAt)}</p>
            )}
            {variant !== 'completed' && action}
        </article>
    );
}
