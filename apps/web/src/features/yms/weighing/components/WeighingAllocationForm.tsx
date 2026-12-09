import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    adjustAllocationSchema,
    formatWeightInput,
    parseWeightInput,
    type AdjustAllocation,
    type DisposalTrip,
} from '@repo/shared';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { formatDateOnly } from '../../../../lib/date-only';
import { formatWeightKg, weighingKeys } from '../../../../lib/weighing';
import { useWasteTypesByIds } from '../../../tms/items/lib/waste-types';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { cn } from '@/lib/utils';
import { WeighingDialogFrame } from './weighing-dialog-frame';
import { OnlineButton } from '@/components/OnlineButton';

function toCents(kg: number): number {
    return Math.round(kg * 100);
}

function toInput(value: number | null): string {
    return value === null ? '' : formatWeightInput(String(value).replace('.', ','));
}

export function WeighingAllocationForm({
    trip,
    onCancel,
    onSaved,
}: {
    trip: DisposalTrip;
    onCancel: () => void;
    onSaved: (trip: DisposalTrip) => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const wasteTypes = useWasteTypesByIds(trip.entries.map((entry) => entry.wasteTypeId));
    const [inputs, setInputs] = useState<Record<string, string>>(() =>
        Object.fromEntries(trip.entries.map((entry) => [entry.id, toInput(entry.allocatedNetWeight)])),
    );
    const [reason, setReason] = useState('');

    const rows = trip.entries.map((entry) => ({ entry, kg: parseWeightInput(inputs[entry.id] ?? '') }));
    const totalCents = rows.reduce((sum, row) => sum + (row.kg !== null ? toCents(row.kg) : 0), 0);
    const netCents = trip.netWeight !== null ? toCents(trip.netWeight) : null;
    const differenceKg = netCents !== null ? (totalCents - netCents) / 100 : null;
    const hasInvalidRow = rows.some((row) => row.kg === null || row.kg <= 0);
    const sumMatches = netCents !== null && totalCents === netCents;
    const reasonValid = reason.trim().length >= 5;
    const unchanged = rows.every(
        (row) =>
            row.entry.allocatedNetWeight !== null &&
            row.kg !== null &&
            toCents(row.kg) === toCents(row.entry.allocatedNetWeight),
    );
    const canSave = !hasInvalidRow && sumMatches && reasonValid && !unchanged;

    const save = useMutation({
        mutationFn: (body: AdjustAllocation) =>
            apiClient.patch<DisposalTrip>(`/api/weighings/trips/${encodeURIComponent(trip.id)}/allocation`, body),
        onSuccess: async (updated) => {
            toast.success('Reparto ajustado.');
            await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
            onSaved(updated);
        },
        onError: async (error) => {
            const apiError = error as ApiError;
            toast.error(apiError.message ?? 'No se pudo ajustar el reparto.');
            if (apiError.statusCode === 409) {
                await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
            }
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!canSave) return;
        const parsed = adjustAllocationSchema.safeParse({
            reason: reason.trim(),
            entries: rows.map((row) => ({ entryId: row.entry.id, allocatedKg: row.kg })),
        });
        if (!parsed.success) {
            toast.error(parsed.error.issues[0]?.message ?? 'Revisa los datos del reparto.');
            return;
        }
        save.mutate(parsed.data);
    }

    return (
        <WeighingDialogFrame
            title="Ajustar reparto"
            description={
                <>
                    Placa {trip.plate} · viaje {trip.tripNumber} del {formatDateOnly(trip.serviceDate)}. Escribe los kg
                    reales de cada residuo. La suma debe ser igual al peso neto de báscula.
                </>
            }
            onSubmit={handleSubmit}
            footer={
                <>
                    <Button type="button" variant="ghost" onClick={onCancel}>
                        Cancelar
                    </Button>
                    <OnlineButton type="submit" disabled={!canSave || save.isPending || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Guardar reparto'}
                    </OnlineButton>
                </>
            }
        >
            <ul className="flex flex-col gap-3">
                {rows.map(({ entry, kg }) => {
                    const inputId = `allocation-${entry.id}`;
                    const invalid = kg === null || kg <= 0;
                    return (
                        <li key={entry.id} className="grid gap-2 rounded-lg border border-border p-3 text-sm">
                            <div className="min-w-0">
                                <p className="break-words font-medium text-foreground">
                                    {entry.clientName ?? entry.generatorName}
                                </p>
                                <p className="break-words text-xs text-muted-foreground">
                                    {wasteTypes.nameOf(entry.wasteTypeId) ?? entry.wasteTypeId} · Generador:{' '}
                                    {entry.generatorName}
                                </p>
                                <p className="text-xs tabular-nums text-muted-foreground">
                                    Declarado: {formatWeightKg(entry.declaredKg)} · Asignado actual:{' '}
                                    {formatWeightKg(entry.allocatedNetWeight)}
                                </p>
                            </div>
                            <div className="grid gap-1">
                                <Label htmlFor={inputId}>Kg asignados</Label>
                                <Input
                                    id={inputId}
                                    inputMode="decimal"
                                    autoComplete="off"
                                    value={inputs[entry.id] ?? ''}
                                    aria-invalid={invalid}
                                    onChange={(e) =>
                                        setInputs((current) => ({
                                            ...current,
                                            [entry.id]: formatWeightInput(e.target.value),
                                        }))
                                    }
                                />
                            </div>
                        </li>
                    );
                })}
            </ul>

            <div
                className="grid shrink-0 grid-cols-3 gap-px overflow-hidden rounded-lg border border-border bg-border text-sm"
                aria-live="polite"
            >
                <div className="bg-background px-3 py-2">
                    <div className="text-xs text-muted-foreground">Peso neto</div>
                    <div className="font-medium tabular-nums text-foreground">{formatWeightKg(trip.netWeight)}</div>
                </div>
                <div className="bg-background px-3 py-2">
                    <div className="text-xs text-muted-foreground">Suma asignada</div>
                    <div className="font-medium tabular-nums text-foreground">{formatWeightKg(totalCents / 100)}</div>
                </div>
                <div className="bg-background px-3 py-2">
                    <div className="text-xs text-muted-foreground">Diferencia</div>
                    <div className={cn('font-semibold tabular-nums', sumMatches ? 'text-foreground' : 'text-destructive')}>
                        {formatWeightKg(differenceKg)}
                    </div>
                </div>
            </div>

            <div className="grid gap-2">
                <Label htmlFor="allocation-reason">Motivo del ajuste</Label>
                <Textarea
                    id="allocation-reason"
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    aria-invalid={reason.length > 0 && !reasonValid}
                />
                <p className="text-xs text-muted-foreground">Mínimo 5 caracteres. Queda registrado en la auditoría.</p>
            </div>
        </WeighingDialogFrame>
    );
}
