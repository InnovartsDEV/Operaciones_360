import { CalendarClock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatDateOnly } from '@/lib/date-only';
import { cn } from '@/lib/utils';

export function RescheduledBadge({ from, className }: { from: string | null; className?: string }) {
    if (!from) return null;
    return (
        <Badge
            variant="outline"
            className={cn('border-transparent bg-sky-500/10 font-normal text-sky-700 dark:text-sky-400', className)}
        >
            <CalendarClock aria-hidden="true" />
            Reprogramado desde {formatDateOnly(from)}
        </Badge>
    );
}
