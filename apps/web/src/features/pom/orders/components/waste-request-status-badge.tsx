import {
    CLIENT_DELIVERY_PENDING_LABEL,
    orderStageDisplay,
    type OrderStageDisplay,
    type OrderStageTone,
    type OrderWorkflowStateRef,
} from '@repo/shared';
import { AlarmClock } from 'lucide-react';
import { Badge } from '../../../../components/ui/badge';
import { formatDateOnly, todayInBogota } from '@/lib/date-only';
import { cn } from '@/lib/utils';
import { TONE_BADGE_CLASS, TONE_DOT_CLASS } from '@/lib/tone-colors';



export function OrderStageBadge({ display, className }: { display: OrderStageDisplay; className?: string }) {
    return (
        <Badge variant="outline" className={cn(TONE_BADGE_CLASS[display.tone], className)}>
            <span className={cn('size-1.5 shrink-0 rounded-full', TONE_DOT_CLASS[display.tone])} />
            {display.label}
        </Badge>
    );
}

export function WasteRequestStatusBadge({
    order,
    audience = 'staff',
    className,
}: {
    order: { workflowState: OrderWorkflowStateRef; pendienteDeProgramacion?: boolean | null };
    audience?: 'staff' | 'client';
    className?: string;
}) {
    return <OrderStageBadge display={orderStageDisplay(order, { audience })} className={className} />;
}

export function orderStageToneClasses(tone: OrderStageTone) {
    return { badge: TONE_BADGE_CLASS[tone], dot: TONE_DOT_CLASS[tone] };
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
    const tone: OrderStageTone = days <= 7 ? 'red' : days <= 30 ? 'yellow' : 'emerald';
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
