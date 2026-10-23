import { CLIENT_DELIVERY_PENDING_LABEL, isScheduledServiceOverdue, type ScheduleServiceRow } from '@repo/shared';
import { Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function ScheduleOverdueBadge({
    service,
    className,
}: {
    service: Pick<ScheduleServiceRow, 'status' | 'serviceDate' | 'isClientDelivery'>;
    className?: string;
}) {
    if (!isScheduledServiceOverdue(service, new Date())) return null;
    return (
        <Badge
            variant="outline"
            className={cn('border-transparent bg-red-500/10 font-normal text-red-700 dark:text-red-400', className)}
        >
            <Clock aria-hidden="true" />
            {service.isClientDelivery ? CLIENT_DELIVERY_PENDING_LABEL : 'Atrasado'}
        </Badge>
    );
}
