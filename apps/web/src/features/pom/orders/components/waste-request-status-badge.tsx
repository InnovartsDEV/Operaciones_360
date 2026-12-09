import {
    CLIENT_DELIVERY_PENDING_LABEL,
    WASTE_REQUEST_DISPLAY_STATUS_LABEL,
    WASTE_REQUEST_STATUS_TONE,
    resolveWasteRequestDisplayStatus,
    type WasteRequestDisplayStatus,
    type WasteRequestStatus,
    type WasteRequestStatusTone,
} from '@repo/shared';
import { AlarmClock } from 'lucide-react';
import { Badge } from '../../../../components/ui/badge';
import { formatDateOnly, todayInBogota } from '@/lib/date-only';
import { cn } from '@/lib/utils';

const TONE_BADGE_CLASS: Record<WasteRequestStatusTone, string> = {
    red: 'border-red-500/30 bg-red-500/12 text-red-700 dark:border-red-400/35 dark:bg-red-400/15 dark:text-red-300',
    rose: 'border-rose-500/25 bg-rose-500/8 text-rose-600 dark:border-rose-400/30 dark:bg-rose-400/12 dark:text-rose-300',
    yellow: 'border-yellow-500/30 bg-yellow-500/12 text-yellow-700 dark:border-yellow-400/35 dark:bg-yellow-400/15 dark:text-yellow-300',
    amber: 'border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300',
    orange: 'border-orange-500/40 bg-orange-500/18 text-orange-700 dark:border-orange-400/40 dark:bg-orange-400/18 dark:text-orange-300',
    sky: 'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-300',
    teal: 'border-teal-500/30 bg-teal-500/12 text-teal-700 dark:border-teal-400/35 dark:bg-teal-400/15 dark:text-teal-300',
    emerald: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300',
    zinc: 'border-zinc-400/30 bg-zinc-500/10 text-zinc-600 dark:border-zinc-500/35 dark:bg-zinc-400/10 dark:text-zinc-400',
}

const TONE_DOT_CLASS: Record<WasteRequestStatusTone, string> = {
    red: 'bg-red-500',
    rose: 'bg-rose-500',
    yellow: 'bg-yellow-500',
    amber: 'bg-amber-500',
    orange: 'bg-orange-500',
    sky: 'bg-sky-500',
    teal: 'bg-teal-500',
    emerald: 'bg-emerald-500',
    zinc: 'bg-zinc-500',
}



export function WasteRequestStatusBadge({
    status,
    pendienteDeProgramacion,
    clientSiesaVerified,
    carteraCheckFailed,
    className,
}: {
    status: WasteRequestStatus | WasteRequestDisplayStatus;
    pendienteDeProgramacion?: boolean | null;
    clientSiesaVerified?: boolean | null;
    carteraCheckFailed?: boolean | null;
    className?: string;
}) {
    const display: WasteRequestDisplayStatus =
        status === 'PENDIENTE_PROGRAMACION'
            ? status
            : resolveWasteRequestDisplayStatus({
                  status,
                  pendienteDeProgramacion,
                  clientSiesaVerified,
                  carteraCheckFailed,
              });
    const tone = WASTE_REQUEST_STATUS_TONE[display];

    return (
        <Badge variant="outline" className={cn(TONE_BADGE_CLASS[tone], className)}>
            <span className={cn('size-1.5 shrink-0 rounded-full', TONE_DOT_CLASS[tone])} />
            {WASTE_REQUEST_DISPLAY_STATUS_LABEL[display]}
        </Badge>
    );
}

const DAY_MS = 86_400_000;

function daysUntil(isoDate: string): number {
    const [ey, em, ed] = isoDate.slice(0, 10).split('-').map(Number);
    const [ty, tm, td] = todayInBogota().split('-').map(Number);
    return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(ty, tm - 1, td)) / DAY_MS);
}

export function ContractValidityBadge({ endDate, className }: { endDate: string | null; className?: string }) {
    if (!endDate) return null;
    const days = daysUntil(endDate);
    const tone: WasteRequestStatusTone = days <= 7 ? 'red' : days <= 30 ? 'yellow' : 'emerald';
    const label = days <= 7 ? 'Por vencer' : days <= 30 ? 'Vence pronto' : 'Vigente';
    return (
        <Badge variant="outline" className={cn(TONE_BADGE_CLASS[tone], className)}>
            <span className={cn('size-1.5 shrink-0 rounded-full', TONE_DOT_CLASS[tone])} />
            {label} · hasta {formatDateOnly(endDate)}
        </Badge>
    );
}

export function WasteRequestOverdueBadge({
    overdue,
    className,
    label,
    requiresTransport,
}: {
    overdue: boolean | null | undefined;
    className?: string;
    label?: string;
    requiresTransport?: boolean;
}) {
    if (!overdue) return null;
    const text = label ?? (requiresTransport === false ? CLIENT_DELIVERY_PENDING_LABEL : 'Atrasada');
    return (
        <Badge variant="outline" className={cn(TONE_BADGE_CLASS.red, className)}>
            <AlarmClock aria-hidden="true" />
            {text}
        </Badge>
    );
}
