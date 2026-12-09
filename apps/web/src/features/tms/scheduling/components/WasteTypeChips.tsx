import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useBusinessTerms } from '../../../../lib/business-terms';

const OVERFLOW_TOOLTIP_LIMIT = 10;

export function WasteTypeOverflowBadge({ hidden }: { hidden: { id: string; name: string }[] }) {
    const terms = useBusinessTerms();
    if (hidden.length === 0) return null;
    const listed = hidden.slice(0, OVERFLOW_TOOLTIP_LIMIT);
    const remaining = hidden.length - listed.length;
    const summary = `${listed.map((type) => type.name).join(', ')}${remaining > 0 ? ` y ${remaining} más` : ''}`;
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Badge
                    variant="outline"
                    tabIndex={0}
                    className="cursor-default font-normal"
                    aria-label={`${hidden.length} tipos de ${terms.item} más: ${summary}`}
                >
                    +{hidden.length}
                </Badge>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
                <ul className="flex flex-col gap-0.5">
                    {listed.map((type) => (
                        <li key={type.id}>{type.name}</li>
                    ))}
                    {remaining > 0 && <li className="opacity-80">y {remaining} más</li>}
                </ul>
            </TooltipContent>
        </Tooltip>
    );
}

export function WasteTypeChips({
    wasteTypes,
    max,
    singleLine,
    className,
}: {
    wasteTypes: { id: string; name: string }[];
    max?: number;
    singleLine?: boolean;
    className?: string;
}) {
    if (wasteTypes.length === 0) {
        return <span className="text-muted-foreground">—</span>;
    }
    const visible = max === undefined ? wasteTypes : wasteTypes.slice(0, max);
    const hidden = max === undefined ? [] : wasteTypes.slice(max);
    return (
        <ul
            className={cn(
                'flex min-w-0 gap-1',
                singleLine ? 'flex-nowrap items-center' : 'flex-wrap',
                className,
            )}
        >
            {visible.map((type) => (
                <li key={type.id} className="min-w-0 max-w-full" title={singleLine ? type.name : undefined}>
                    <Badge variant="secondary" className="max-w-full font-normal">
                        <span className="truncate">{type.name}</span>
                    </Badge>
                </li>
            ))}
            {hidden.length > 0 && (
                <li className="shrink-0">
                    <WasteTypeOverflowBadge hidden={hidden} />
                </li>
            )}
        </ul>
    );
}
