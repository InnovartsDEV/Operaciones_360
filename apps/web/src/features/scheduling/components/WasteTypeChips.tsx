import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function WasteTypeChips({
    wasteTypes,
    className,
}: {
    wasteTypes: { id: string; name: string }[];
    className?: string;
}) {
    if (wasteTypes.length === 0) {
        return <span className="text-muted-foreground">—</span>;
    }
    return (
        <ul className={cn('flex min-w-0 flex-wrap gap-1', className)}>
            {wasteTypes.map((type) => (
                <li key={type.id} className="min-w-0 max-w-full">
                    <Badge variant="secondary" className="max-w-full font-normal">
                        <span className="truncate">{type.name}</span>
                    </Badge>
                </li>
            ))}
        </ul>
    );
}
