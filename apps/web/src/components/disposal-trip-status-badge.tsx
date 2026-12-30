import type { DisposalTripStatus } from '@repo/shared';
import { Badge } from './ui/badge';
import { cn } from '@/lib/utils';
import { DISPOSAL_TRIP_STATUS_LABEL } from '@/lib/weighing';
import { TONE_BADGE_CLASS, TONE_DOT_CLASS } from '@/lib/tone-colors';

const STATUS_BADGE_CLASS: Record<DisposalTripStatus, string> = {
    PENDIENTE_INGRESO: TONE_BADGE_CLASS.amber,
    EN_PLANTA: TONE_BADGE_CLASS.sky,
    FINALIZADO: TONE_BADGE_CLASS.emerald,
};

const STATUS_DOT_CLASS: Record<DisposalTripStatus, string> = {
    PENDIENTE_INGRESO: TONE_DOT_CLASS.amber,
    EN_PLANTA: TONE_DOT_CLASS.sky,
    FINALIZADO: TONE_DOT_CLASS.emerald,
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
            className={cn(TONE_BADGE_CLASS.amber, className)}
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
