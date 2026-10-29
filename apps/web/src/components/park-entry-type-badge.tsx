import { PARK_ENTRY_TYPE_LABEL, type ParkEntryType } from '@repo/shared';
import { Badge } from './ui/badge';

export function ParkEntryTypeBadge({ type }: { type: ParkEntryType }) {
    return <Badge variant="outline">{PARK_ENTRY_TYPE_LABEL[type]}</Badge>;
}

export function ParkEntryTypeBadges({
    types,
    emptyLabel = '—',
}: {
    types: readonly ParkEntryType[];
    emptyLabel?: string | null;
}) {
    if (types.length === 0) {
        return emptyLabel ? <span className="text-muted-foreground">{emptyLabel}</span> : null;
    }
    return (
        <span className="inline-flex flex-wrap gap-1">
            {types.map((type) => (
                <ParkEntryTypeBadge key={type} type={type} />
            ))}
        </span>
    );
}
