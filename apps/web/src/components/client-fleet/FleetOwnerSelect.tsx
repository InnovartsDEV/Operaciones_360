import type { FleetOwnerFilter } from '@repo/shared';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const OWNER_LABEL: Record<FleetOwnerFilter, string> = {
    bioger: 'Bioger',
    clients: 'Clientes',
    all: 'Todos',
};

export function FleetOwnerSelect({
    value,
    onChange,
}: {
    value: FleetOwnerFilter;
    onChange: (value: FleetOwnerFilter) => void;
}) {
    return (
        <Select value={value} onValueChange={(next) => onChange(next as FleetOwnerFilter)}>
            <SelectTrigger className="w-full sm:w-52" aria-label="Propietario">
                <span className="text-muted-foreground">Propietario:</span>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {(Object.keys(OWNER_LABEL) as FleetOwnerFilter[]).map((owner) => (
                    <SelectItem key={owner} value={owner}>
                        {OWNER_LABEL[owner]}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

export function ClientFleetBadge({ clientName }: { clientName?: string | null }) {
    return <Badge variant="outline">Flota de {clientName ?? 'cliente'}</Badge>;
}
