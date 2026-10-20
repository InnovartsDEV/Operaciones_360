import { CalendarClock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatDateOnly } from '@/lib/date-only';
import { cn } from '@/lib/utils';

export function RescheduledBadge({
    from,
    compact,
    className,
}: {
    from: string | null;
    compact?: boolean;
    className?: string;
}) {
    if (!from) return null;
    const label = `Reprogramado desde ${formatDateOnly(from)}`;
    return (
        <Badge
            variant="outline"
            title={compact ? label : undefined}
            aria-label={compact ? label : undefined}
            className={cn('border-transparent bg-sky-500/10 font-normal text-sky-700 dark:text-sky-400', className)}
        >
            <CalendarClock aria-hidden="true" />
            {compact ? 'Reprogramado' : label}
        </Badge>
    );
}
