import type { DriverServiceItem } from '@repo/shared';
import { CheckCircle2, Clock, Truck, XCircle, type LucideIcon } from 'lucide-react';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/utils';

type Status = DriverServiceItem['status'];

const STATUS_META: Record<Status, { label: string; icon: LucideIcon; className: string }> = {
    PROGRAMADO: {
        label: 'Programado',
        icon: Clock,
        className: 'border-transparent bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
    },
    EN_RUTA: {
        label: 'En ruta',
        icon: Truck,
        className: 'border-transparent bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
    },
    EJECUTADO: {
        label: 'Completado',
        icon: CheckCircle2,
        className: 'border-transparent bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
    },
    CANCELADO: {
        label: 'Cancelado',
        icon: XCircle,
        className: 'border-transparent bg-muted text-muted-foreground',
    },
};

const TIMELINE: Status[] = ['PROGRAMADO', 'EN_RUTA', 'EJECUTADO'];

export function ServiceStatusBadge({ status, className }: { status: Status; className?: string }) {
    const meta = STATUS_META[status];
    const Icon = meta.icon;
    return (
        <Badge className={cn('shrink-0', meta.className, className)}>
            <Icon aria-hidden="true" />
            {meta.label}
        </Badge>
    );
}

export function ServiceTimeline({ status }: { status: Status }) {
    const current = TIMELINE.indexOf(status);
    return (
        <ol className="flex gap-2" aria-label="Avance del servicio">
            {TIMELINE.map((step, index) => (
                <li
                    key={step}
                    className="flex flex-1 flex-col gap-1"
                    aria-current={index === current ? 'step' : undefined}
                >
                    <span className={cn('h-1.5 rounded-full', index <= current ? 'bg-primary' : 'bg-muted')} />
                    <span
                        className={cn(
                            'text-[11px]',
                            index === current ? 'font-medium text-foreground' : 'text-muted-foreground',
                        )}
                    >
                        {STATUS_META[step].label}
                    </span>
                </li>
            ))}
        </ol>
    );
}
