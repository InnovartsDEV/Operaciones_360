import type { DisposalTripStatus } from '@repo/shared';
import { Badge } from './ui/badge';
import { cn } from '@/lib/utils';
import { DISPOSAL_TRIP_STATUS_LABEL } from '@/lib/weighing';

const STATUS_BADGE_CLASS: Record<DisposalTripStatus, string> = {
    PENDIENTE_INGRESO:
        'border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300',
    EN_PLANTA:
        'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-300',
    FINALIZADO:
        'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300',
};

const STATUS_DOT_CLASS: Record<DisposalTripStatus, string> = {
    PENDIENTE_INGRESO: 'bg-amber-500',
    EN_PLANTA: 'bg-sky-500',
    FINALIZADO: 'bg-emerald-500',
};

export function UnloadPendingBadge({
    status,
    unloadedAt,
    unloadConfirmationRequired = true,
    className,
}: {
    status: DisposalTripStatus;
    unloadedAt: string | null;
    unloadConfirmationRequired?: boolean;
    className?: string;
}) {
    if (status !== 'EN_PLANTA' || unloadedAt || !unloadConfirmationRequired) return null;
    return (
        <Badge
            variant="outline"
            className={cn(
                'border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300',
                className,
            )}
        >
            Esperando descarga
        </Badge>
    );
}

export function DisposalTripStatusBadge({ status, className }: { status: DisposalTripStatus; className?: string }) {
    return (
        <Badge variant="outline" className={cn(STATUS_BADGE_CLASS[status], className)}>
            <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', STATUS_DOT_CLASS[status])} />
            {DISPOSAL_TRIP_STATUS_LABEL[status]}
        </Badge>
    );
}
