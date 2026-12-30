import type { ScheduledService } from '@repo/shared';
import { CalendarPlus, Route } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { SOURCE_LABEL } from '../lib/schedule-labels';
import { FLAT_BADGE_CLASS, SOFT_TINT_CLASS } from '@/lib/tone-colors';

const TYPE_CLASS: Record<ScheduledService['sourceType'], string> = {
    FIXED_ROUTE: FLAT_BADGE_CLASS.info,
    AD_HOC: SOFT_TINT_CLASS.warning,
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
