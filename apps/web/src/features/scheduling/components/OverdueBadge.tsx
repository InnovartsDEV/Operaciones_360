import { isScheduledServiceOverdue, type ScheduleServiceRow } from '@repo/shared';
import { Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function ScheduleOverdueBadge({
    service,
    className,
}: {
    service: Pick<ScheduleServiceRow, 'status' | 'serviceDate' | 'pickupTime' | 'durationMinutes'>;
    className?: string;
}) {
    if (!isScheduledServiceOverdue(service, new Date())) return null;
    return (
        <Badge
            variant="outline"
            className={cn('border-transparent bg-red-500/10 font-normal text-red-700 dark:text-red-400', className)}
        >
            <Clock aria-hidden="true" />
            Atrasado
        </Badge>
    );
}
