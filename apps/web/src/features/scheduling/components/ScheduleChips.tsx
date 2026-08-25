import { useQuery } from '@tanstack/react-query';
import type { Client, ScheduledService, ScheduledWasteRequestService, Vehicle } from '@repo/shared';
import { Ban } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

function ClientName({ clientId }: { clientId: string }) {
    const { data } = useQuery({
        queryKey: ['client', clientId] as const,
        queryFn: () => apiClient.get<Client>(`/api/clients/${clientId}`),
    });
    return <>{data?.name ?? clientId}</>;
}

export function ServiceChip({
    service,
    vehicle,
    onExclude,
    canExclude,
}: {
    service: ScheduledService;
    vehicle: Vehicle | undefined;
    onExclude: (service: ScheduledService) => void;
    canExclude: boolean;
}) {
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    className="flex w-full items-center gap-1.5 rounded-md border border-primary/20 bg-primary/10 px-1.5 py-1 text-left text-xs text-primary transition-colors hover:bg-primary/20"
                >
                    <span className="truncate font-medium">
                        <ClientName clientId={service.clientId} />
                    </span>
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64">
                <div className="flex flex-col gap-1">
                    <p className="font-medium text-foreground">
                        <ClientName clientId={service.clientId} />
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">{vehicle?.plate ?? service.vehicleId}</p>
                </div>
                {canExclude && (
                    <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => onExclude(service)}
                    >
                        <Ban />
                        Excluir para esta fecha
                    </Button>
                )}
            </PopoverContent>
        </Popover>
    );
}

export function ExclusiveServiceChip({
    service,
    vehicle,
}: {
    service: ScheduledWasteRequestService;
    vehicle: Vehicle | undefined;
}) {
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    className="flex w-full items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-1 text-left text-xs text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-400"
                >
                    {service.pickupTime && (
                        <span className="font-mono text-[10px] shrink-0">{service.pickupTime}</span>
                    )}
                    <span className="truncate font-medium">{service.requesterName}</span>
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64">
                <div className="flex flex-col gap-1">
                    <p className="font-medium text-foreground">{service.requesterName}</p>
                    <p className="font-mono text-xs text-muted-foreground">{service.folio}</p>
                    <p className="font-mono text-xs text-muted-foreground">{vehicle?.plate ?? service.vehicleId}</p>
                    {service.pickupTime && (
                        <p className="text-xs text-muted-foreground">
                            Hora: {service.pickupTime}
                            {service.durationMinutes ? ` (${service.durationMinutes} min)` : ''}
                        </p>
                    )}
                    {service.driverName && (
                        <p className="text-xs text-muted-foreground">Conductor: {service.driverName}</p>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
