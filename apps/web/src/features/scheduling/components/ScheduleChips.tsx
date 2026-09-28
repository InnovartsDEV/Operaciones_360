import { useState } from 'react';
import { isScheduledServiceCompleted, type ScheduledService, type Vehicle } from '@repo/shared';
import { AlertTriangle, Ban, CheckCircle2, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const PRIORITY_OPTIONS: { value: ScheduledService['priority']; label: string }[] = [
    { value: 'BAJA', label: 'Baja' },
    { value: 'MEDIA', label: 'Media' },
    { value: 'ALTA', label: 'Alta' },
    { value: 'URGENTE', label: 'Urgente' },
];

const STATUS_LABEL: Record<ScheduledService['status'], string> = {
    PROGRAMADO: 'Programado',
    CONFIRMADO: 'Confirmado',
    EN_RUTA: 'En ruta',
    RECOLECTANDO: 'Recolectando',
    PENDIENTE_INGRESO: 'Pendiente de ingreso',
    EJECUTADO: 'Ejecutado',
    CANCELADO: 'Cancelado',
};

const EXECUTION_RESULT_LABEL: Record<NonNullable<ScheduledService['result']>['executionResult'], string> = {
    EJECUTADO: 'Ejecutado',
    PARCIAL: 'Ejecutado parcialmente',
    NO_EJECUTADO: 'No ejecutado',
};

const PRIORITY_LABEL: Record<ScheduledService['priority'], string> = {
    BAJA: 'Baja',
    MEDIA: 'Media',
    ALTA: 'Alta',
    URGENTE: 'Urgente',
};

export function ServiceChip({
    service,
    vehicle,
    onExclude,
    canExclude,
    onCancel,
    canCancel,
    onOpenResultForm,
    canRecordResult,
    onUpdatePriority,
    canUpdatePriority,
}: {
    service: ScheduledService;
    vehicle: Vehicle | undefined;
    onExclude: (service: ScheduledService) => void;
    canExclude: boolean;
    onCancel: (service: ScheduledService) => void;
    canCancel: boolean;
    onOpenResultForm?: (service: ScheduledService) => void;
    canRecordResult?: boolean;
    onUpdatePriority?: (service: ScheduledService, priority: ScheduledService['priority']) => void;
    canUpdatePriority?: boolean;
}) {
    const isAdHoc = service.sourceType === 'AD_HOC';
    const isExecuted = service.status === 'EJECUTADO';
    const isPendingEntry = service.status === 'PENDIENTE_INGRESO';
    const isLocked = isScheduledServiceCompleted(service.status);
    const isPriority = service.priority === 'ALTA' || service.priority === 'URGENTE';
    const [pendingPriority, setPendingPriority] = useState<ScheduledService['priority']>(service.priority);
    const title = service.clientId
        ? (service.clientName ?? service.label ?? service.clientId)
        : (service.label ?? service.id);

    return (
        <Popover onOpenChange={(open) => open && setPendingPriority(service.priority)}>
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
                    {isPendingEntry && <Clock className="size-3 shrink-0 text-sky-600 dark:text-sky-400" />}
                    {isPriority && (
                        <AlertTriangle
                            className={
                                service.priority === 'URGENTE'
                                    ? 'size-3 shrink-0 text-red-600 dark:text-red-400'
                                    : 'size-3 shrink-0 text-orange-600 dark:text-orange-400'
                            }
                        />
                    )}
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
                    {service.result && (
                        <p className="text-xs text-muted-foreground">
                            Resultado: {EXECUTION_RESULT_LABEL[service.result.executionResult]}
                        </p>
                    )}
                    {isPriority && (
                        <p
                            className={
                                service.priority === 'URGENTE'
                                    ? 'text-xs font-medium text-red-600 dark:text-red-400'
                                    : 'text-xs font-medium text-orange-600 dark:text-orange-400'
                            }
                        >
                            Prioridad: {PRIORITY_LABEL[service.priority]}
                        </p>
                    )}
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
                {canUpdatePriority && onUpdatePriority && (
                    <div className="flex flex-col gap-1.5 border-t border-border pt-2">
                        <Label htmlFor={`priority-${service.id}`} className="text-xs text-muted-foreground">
                            Prioridad
                        </Label>
                        <div className="flex gap-1.5">
                            <Select
                                value={pendingPriority}
                                onValueChange={(value) => setPendingPriority(value as ScheduledService['priority'])}
                            >
                                <SelectTrigger id={`priority-${service.id}`} size="sm" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {PRIORITY_OPTIONS.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                            {option.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {pendingPriority !== service.priority && (
                                <Button size="sm" onClick={() => onUpdatePriority(service, pendingPriority)}>
                                    Guardar
                                </Button>
                            )}
                        </div>
                    </div>
                )}
                {canRecordResult && onOpenResultForm && (
                    <Button variant="outline" size="sm" onClick={() => onOpenResultForm(service)}>
                        <CheckCircle2 />
                        {service.result ? 'Editar resultado' : 'Registrar resultado'}
                    </Button>
                )}
                {canExclude && !isAdHoc && !isLocked && (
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
                {canCancel && isAdHoc && !isLocked && (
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
