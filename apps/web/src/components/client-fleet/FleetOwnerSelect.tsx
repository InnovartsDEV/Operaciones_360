import type { FleetOwnerFilter } from '@repo/shared';
import { authClient } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function FleetOwnerSelect({
    value,
    onChange,
}: {
    value: FleetOwnerFilter;
    onChange: (value: FleetOwnerFilter) => void;
}) {
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const labels: Record<FleetOwnerFilter, string> = {
        bioger: activeOrganization?.name ?? 'Propios',
        clients: 'Clientes',
        all: 'Todos',
    };

    return (
        <Select value={value} onValueChange={(next) => onChange(next as FleetOwnerFilter)}>
            <SelectTrigger className="w-full sm:w-52" aria-label="Propietario">
                <span className="text-muted-foreground">Propietario:</span>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {(Object.keys(labels) as FleetOwnerFilter[]).map((owner) => (
                    <SelectItem key={owner} value={owner}>
                        {labels[owner]}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

export function ClientFleetBadge({ clientName }: { clientName?: string | null }) {
    return <Badge variant="outline">Flota de {clientName ?? 'cliente'}</Badge>;
}
