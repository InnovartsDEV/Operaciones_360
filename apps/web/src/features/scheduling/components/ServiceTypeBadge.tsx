import type { ScheduledService } from '@repo/shared';
import { CalendarPlus, Route } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { SOURCE_LABEL } from '../lib/schedule-labels';

const TYPE_CLASS: Record<ScheduledService['sourceType'], string> = {
    FIXED_ROUTE: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
    AD_HOC: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
};

export function ServiceTypeBadge({ sourceType }: { sourceType: ScheduledService['sourceType'] }) {
    const Icon = sourceType === 'FIXED_ROUTE' ? Route : CalendarPlus;
    return (
        <Badge variant="outline" className={cn('border-transparent font-medium', TYPE_CLASS[sourceType])}>
            <Icon aria-hidden="true" />
            {SOURCE_LABEL[sourceType]}
        </Badge>
    );
}
