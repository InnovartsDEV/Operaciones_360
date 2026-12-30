import { Badge } from '../ui/badge';
import { cn } from '@/lib/utils';
import { TONE_BADGE_CLASS } from '@/lib/tone-colors';

export function WasteClassificationBadges({
    hazardous,
    ordinary,
    className,
}: {
    hazardous: boolean;
    ordinary: boolean;
    className?: string;
}) {
    if (!hazardous && !ordinary) return <span className="text-muted-foreground">—</span>;
    return (
        <span className={cn('inline-flex flex-wrap gap-1', className)}>
            {hazardous && <Badge variant="destructive">Peligroso</Badge>}
            {ordinary && (
                <Badge variant="outline" className={TONE_BADGE_CLASS.sky}>
                    Ordinario
                </Badge>
            )}
        </span>
    );
}
