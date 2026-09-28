import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    computeTripNetWeight,
    exitWeightError,
    parseWeightInput,
    registerExitSchema,
    type DisposalTrip,
    type RegisterExit,
    type Scale,
} from '@repo/shared';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { formatDateOnly } from '../../lib/date-only';
import { formatWeighingTime, formatWeightKg, weighingKeys } from '../../lib/weighing';
import { useOnlineStatus } from '../../hooks/use-online-status';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { cn } from '@/lib/utils';
import { ScaleSelectField, WeightField } from './weighing-fields';

export function WeighingExitForm({
    trip,
    scales,
    siteNameById,
    onDone,
}: {
    trip: DisposalTrip;
    scales: Scale[];
    siteNameById: Map<string, string>;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const siteScales = useMemo(
        () =>
            scales.filter(
                (scale) => scale.active && (!trip.disposalSiteId || scale.disposalSiteId === trip.disposalSiteId),
            ),
        [scales, trip.disposalSiteId],
    );
    const [scaleId, setScaleId] = useState(() =>
        siteScales.some((scale) => scale.id === trip.entryScaleId) ? (trip.entryScaleId ?? '') : '',
    );
    const [weightInput, setWeightInput] = useState('');
    const [observations, setObservations] = useState(trip.observations ?? '');
    const [submitted, setSubmitted] = useState(false);
    const selectedScale = siteScales.find((scale) => scale.id === scaleId) ?? null;
    const exitWeight = parseWeightInput(weightInput);
    const entryWeight = trip.entryWeight;
    const netWeight = entryWeight !== null && exitWeight !== null ? computeTripNetWeight(entryWeight, exitWeight) : null;
    const weightError = exitWeightError(entryWeight, exitWeight, selectedScale?.maxCapacity ?? null);
    const scaleError = scaleId ? null : 'Selecciona la báscula de salida.';
    const siteName = trip.disposalSiteId ? (siteNameById.get(trip.disposalSiteId) ?? '—') : '—';

    const save = useMutation({
        mutationFn: (body: RegisterExit) => apiClient.post<DisposalTrip>(`/api/weighing/trips/${trip.id}/exit`, body),
        onSuccess: async (updated) => {
            toast.success(`Salida registrada — neto ${formatWeightKg(updated.netWeight)}. El viaje queda finalizado.`);
            await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
            onDone();
        },
        onError: async (error) => {
            const apiError = error as ApiError;
            toast.error(apiError.message ?? 'No se pudo registrar la salida.');
            if (apiError.statusCode === 409) {
                await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
                onDone();
            }
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitted(true);
        if (scaleError || weightError || exitWeight === null) return;
        const parsed = registerExitSchema.safeParse({
            scaleId,
            weight: exitWeight,
            observations: observations.trim() || null,
        });
        if (!parsed.success) {
            toast.error(parsed.error.issues[0]?.message ?? 'Revisa los datos de la salida.');
            return;
        }
        save.mutate(parsed.data);
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Registrar salida</DialogTitle>
                <DialogDescription>
                    Placa {trip.plate} · viaje {trip.tripNumber} del {formatDateOnly(trip.serviceDate)}. Digita el peso
                    vacío que marca la báscula; la hora de salida la toma el sistema.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
                    <div>
                        <dt className="text-xs text-muted-foreground">Sitio de disposición</dt>
                        <dd className="font-medium text-foreground">{siteName}</dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">Hora de ingreso</dt>
                        <dd className="font-medium tabular-nums text-foreground">{formatWeighingTime(trip.entryAt)}</dd>
                    </div>
                </dl>

                <ScaleSelectField
                    id="weighing-exit-scale"
                    label="Báscula de salida"
                    scales={siteScales}
                    siteNameById={siteNameById}
                    value={scaleId}
                    onChange={setScaleId}
                    error={submitted ? scaleError : null}
                    emptyMessage="No hay básculas activas en este sitio"
                />

                <WeightField
                    id="weighing-exit-weight"
                    label="Peso vacío"
                    value={weightInput}
                    onChange={setWeightInput}
                    hint={
                        selectedScale?.maxCapacity != null
                            ? `Capacidad máxima de la báscula: ${formatWeightKg(selectedScale.maxCapacity)}.`
                            : null
                    }
                    error={submitted || (exitWeight !== null && weightError) ? weightError : null}
                />

                <div
                    className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-border bg-border text-sm"
                    aria-live="polite"
                >
                    <div className="bg-background px-3 py-2">
                        <div className="text-xs text-muted-foreground">Peso lleno</div>
                        <div className="font-medium tabular-nums text-foreground">{formatWeightKg(entryWeight)}</div>
                    </div>
                    <div className="bg-background px-3 py-2">
                        <div className="text-xs text-muted-foreground">Peso vacío</div>
                        <div className="font-medium tabular-nums text-foreground">{formatWeightKg(exitWeight)}</div>
                    </div>
                    <div className="bg-background px-3 py-2">
                        <div className="text-xs text-muted-foreground">Peso neto</div>
                        <div
                            className={cn(
                                'font-semibold tabular-nums',
                                netWeight !== null && netWeight < 0 ? 'text-destructive' : 'text-foreground',
                            )}
                        >
                            {formatWeightKg(netWeight)}
                        </div>
                    </div>
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="weighing-exit-observations">Observaciones del viaje (opcional)</Label>
                    <Textarea
                        id="weighing-exit-observations"
                        maxLength={1000}
                        value={observations}
                        onChange={(e) => setObservations(e.target.value)}
                    />
                </div>

                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Registrando…' : 'Registrar salida'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
