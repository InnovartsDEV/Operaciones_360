import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function WasteTypeOverflowBadge({ hidden }: { hidden: { id: string; name: string }[] }) {
    if (hidden.length === 0) return null;
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Badge
                    variant="outline"
                    tabIndex={0}
                    className="cursor-default font-normal"
                    aria-label={`${hidden.length} tipos de residuo más: ${hidden.map((type) => type.name).join(', ')}`}
                >
                    +{hidden.length}
                </Badge>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
                <ul className="flex flex-col gap-0.5">
                    {hidden.map((type) => (
                        <li key={type.id}>{type.name}</li>
                    ))}
                </ul>
            </TooltipContent>
        </Tooltip>
    );
}

export function WasteTypeChips({
    wasteTypes,
    max,
    className,
}: {
    wasteTypes: { id: string; name: string }[];
    max?: number;
    className?: string;
}) {
    if (wasteTypes.length === 0) {
        return <span className="text-muted-foreground">—</span>;
    }
    const visible = max === undefined ? wasteTypes : wasteTypes.slice(0, max);
    const hidden = max === undefined ? [] : wasteTypes.slice(max);
    return (
        <ul className={cn('flex min-w-0 flex-wrap gap-1', className)}>
            {visible.map((type) => (
                <li key={type.id} className="min-w-0 max-w-full">
                    <Badge variant="secondary" className="max-w-full font-normal">
                        <span className="truncate">{type.name}</span>
                    </Badge>
                </li>
            ))}
            {hidden.length > 0 && (
                <li>
                    <WasteTypeOverflowBadge hidden={hidden} />
                </li>
            )}
        </ul>
    );
}
