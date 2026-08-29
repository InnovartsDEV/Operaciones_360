import { useQuery } from '@tanstack/react-query';
import type { Client, ScheduledService, Vehicle } from '@repo/shared';
import { Ban, CheckCircle2 } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const STATUS_LABEL: Record<ScheduledService['status'], string> = {
    PROGRAMADO: 'Programado',
    EJECUTADO: 'Ejecutado',
    CANCELADO: 'Cancelado',
};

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
    onCancel,
    canCancel,
    onUpdateStatus,
    canUpdateStatus,
}: {
    service: ScheduledService;
    vehicle: Vehicle | undefined;
    onExclude: (service: ScheduledService) => void;
    canExclude: boolean;
    onCancel: (service: ScheduledService) => void;
    canCancel: boolean;
    onUpdateStatus?: (service: ScheduledService, status: ScheduledService['status']) => void;
    canUpdateStatus?: boolean;
}) {
    const isAdHoc = service.sourceType === 'AD_HOC';
    const isExecuted = service.status === 'EJECUTADO';
    const title = service.clientId ? (
        <ClientName clientId={service.clientId} />
    ) : (
        (service.label ?? service.id)
    );

    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    className={
                        isAdHoc
                            ? 'flex w-full items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-1 text-left text-xs text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-400'
                            : 'flex w-full items-center gap-1.5 rounded-md border border-primary/20 bg-primary/10 px-1.5 py-1 text-left text-xs text-primary transition-colors hover:bg-primary/20'
                    }
                >
                    {isExecuted && <CheckCircle2 className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />}
                    {isAdHoc && service.pickupTime && (
                        <span className="font-mono text-[10px] shrink-0">{service.pickupTime}</span>
                    )}
                    <span className="truncate font-medium">{title}</span>
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64">
                <div className="flex flex-col gap-1">
                    <p className="font-medium text-foreground">{title}</p>
                    {isAdHoc && service.label && (
                        <p className="font-mono text-xs text-muted-foreground">{service.label}</p>
                    )}
                    <p className="font-mono text-xs text-muted-foreground">{vehicle?.plate ?? service.vehicleId}</p>
                    <p className="text-xs text-muted-foreground">Estado: {STATUS_LABEL[service.status]}</p>
                    {isAdHoc && service.pickupTime && (
                        <p className="text-xs text-muted-foreground">
                            Hora: {service.pickupTime}
                            {service.durationMinutes ? ` (${service.durationMinutes} min)` : ''}
                        </p>
                    )}
                    {isAdHoc && service.driverName && (
                        <p className="text-xs text-muted-foreground">Conductor: {service.driverName}</p>
                    )}
                </div>
                {canUpdateStatus && onUpdateStatus && (
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onUpdateStatus(service, isExecuted ? 'PROGRAMADO' : 'EJECUTADO')}
                    >
                        <CheckCircle2 />
                        {isExecuted ? 'Marcar como programado' : 'Marcar como ejecutado'}
                    </Button>
                )}
                {canExclude && !isAdHoc && (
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
                {canCancel && isAdHoc && (
                    <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => onCancel(service)}
                    >
                        <Ban />
                        Cancelar servicio
                    </Button>
                )}
            </PopoverContent>
        </Popover>
    );
}
