import { useState } from 'react';
import type { ScheduledService, ScheduleServiceRow } from '@repo/shared';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PRIORITY_BADGE_CLASS, PRIORITY_OPTIONS, scheduleServiceTitle } from '../lib/schedule-labels';

const PRIORITY_HINT: Record<ScheduledService['priority'], string> = {
    BAJA: 'Puede moverse si el día se complica.',
    MEDIA: 'Prioridad habitual del servicio.',
    ALTA: 'Debe atenderse en la jornada programada.',
    URGENTE: 'Atención inmediata; se resalta en la tabla.',
};

export function SchedulePriorityDialog({
    service,
    pending,
    onSave,
    onCancel,
}: {
    service: ScheduleServiceRow;
    pending: boolean;
    onSave: (priority: ScheduledService['priority']) => void;
    onCancel: () => void;
}) {
    const [priority, setPriority] = useState<ScheduledService['priority']>(service.priority);

    return (
        <>
            <DialogHeader>
                <DialogTitle>Cambiar prioridad</DialogTitle>
                <DialogDescription>{scheduleServiceTitle(service)}</DialogDescription>
            </DialogHeader>
            <RadioGroup
                value={priority}
                onValueChange={(value) => setPriority(value as ScheduledService['priority'])}
                className="grid gap-2 sm:grid-cols-2"
            >
                {PRIORITY_OPTIONS.map((option) => {
                    const id = `priority-${service.id}-${option.value}`;
                    const selected = priority === option.value;
                    return (
                        <Label
                            key={option.value}
                            htmlFor={id}
                            className={cn(
                                'flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal transition-colors',
                                selected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/40',
                            )}
                        >
                            <RadioGroupItem id={id} value={option.value} className="mt-0.5" />
                            <span className="flex flex-col gap-1">
                                <span
                                    className={cn(
                                        'w-fit rounded-md px-2 py-0.5 text-xs font-medium',
                                        PRIORITY_BADGE_CLASS[option.value],
                                    )}
                                >
                                    {option.label}
                                    {option.value === service.priority ? ' · actual' : ''}
                                </span>
                                <span className="text-xs text-muted-foreground">{PRIORITY_HINT[option.value]}</span>
                            </span>
                        </Label>
                    );
                })}
            </RadioGroup>
            <DialogFooter>
                <Button type="button" variant="ghost" onClick={onCancel}>
                    Cancelar
                </Button>
                <Button type="button" disabled={pending || priority === service.priority} onClick={() => onSave(priority)}>
                    {pending ? 'Guardando…' : 'Guardar prioridad'}
                </Button>
            </DialogFooter>
        </>
    );
}
