import { Badge } from '../ui/badge';
import { cn } from '@/lib/utils';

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
            {hazardous && <Badge variant="destructive">RESPEL</Badge>}
            {ordinary && (
                <Badge
                    variant="outline"
                    className="border-sky-500/30 bg-sky-500/12 text-sky-700 dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-300"
                >
                    Ordinario
                </Badge>
            )}
        </span>
    );
}
