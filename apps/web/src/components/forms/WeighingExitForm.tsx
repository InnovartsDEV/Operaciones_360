import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    WASTE_REQUEST_CATALOG_CODES,
    computeTripNetWeight,
    exitWeightError,
    isExitBeforeEntry,
    parseWeightInput,
    registerExitSchema,
    type DisposalTrip,
    type RegisterExit,
    type Scale,
} from '@repo/shared';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { formatDateOnly } from '../../lib/date-only';
import { formatWeighingTime, formatWeightKg, readScaleWeight, weighingKeys } from '../../lib/weighing';
import { useParametersForType } from '../../lib/waste-request-catalogs';
import { useDrivers, useVehicle } from '../../features/scheduling';
import { useOnlineStatus } from '../../hooks/use-online-status';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { cn } from '@/lib/utils';
import { ScaleSelectField, WeightField } from './weighing-fields';

function toLocalInput(date: Date): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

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
    const [exitAtInput, setExitAtInput] = useState(() => toLocalInput(new Date()));
    const [exitAtEdited, setExitAtEdited] = useState(false);
    const { data: vehicle } = useVehicle(trip.vehicleId);
    const { data: drivers } = useDrivers();
    const { data: wasteTypes } = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
    const selectedScale = siteScales.find((scale) => scale.id === scaleId) ?? null;
    const exitWeight = parseWeightInput(weightInput);
    const entryWeight = trip.entryWeight;
    const netWeight = entryWeight !== null && exitWeight !== null ? computeTripNetWeight(entryWeight, exitWeight) : null;
    const weightError =
        exitWeight === null
            ? 'Ingresa el peso vacío registrado por la báscula'
            : exitWeightError(entryWeight, exitWeight, selectedScale?.maxCapacity ?? null);
    const exitAtDate = exitAtInput ? new Date(exitAtInput) : null;
    const exitAtIso = exitAtDate && !Number.isNaN(exitAtDate.getTime()) ? exitAtDate.toISOString() : null;
    const exitBeforeEntry = isExitBeforeEntry(trip.entryAt, exitAtIso);
    const driverName = trip.driverId ? (drivers?.find((driver) => driver.id === trip.driverId)?.name ?? null) : null;
    const clientNames = [...new Set(trip.entries.map((entry) => entry.clientName ?? entry.generatorName))];
    const wasteNames = [
        ...new Set(
            trip.entries.map((entry) => wasteTypes?.find((type) => type.id === entry.wasteTypeId)?.name ?? entry.wasteTypeId),
        ),
    ];
    const scaleError = scaleId ? null : 'Selecciona la báscula de salida.';
    const siteName = trip.disposalSiteId ? (siteNameById.get(trip.disposalSiteId) ?? '—') : '—';

    const save = useMutation({
        mutationFn: (body: RegisterExit) => apiClient.post<DisposalTrip>(`/api/weighing/trips/${trip.id}/exit`, body),
        onSuccess: async (updated) => {
            toast.success(`Pesaje vacío registrado — peso neto calculado correctamente (${formatWeightKg(updated.netWeight)}).`);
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

    const readScale = useMutation({
        mutationFn: () => readScaleWeight(scaleId),
        onSuccess: (reading) => setWeightInput(String(reading.weight)),
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo leer la báscula.'),
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitted(true);
        if (scaleError || weightError || exitWeight === null) return;
        if (!exitAtIso) {
            toast.error('La fecha y hora de salida no es válida.');
            return;
        }
        const parsed = registerExitSchema.safeParse({
            scaleId,
            weight: exitWeight,
            exitAt: exitAtEdited ? exitAtIso : null,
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
                <DialogTitle>Registrar pesaje vacío</DialogTitle>
                <DialogDescription>
                    Placa {trip.plate} · viaje {trip.tripNumber} del {formatDateOnly(trip.serviceDate)}. Digita el peso
                    vacío que marca la báscula; la hora de salida la toma el sistema.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-border bg-muted/40 p-3 text-sm">
                    <div>
                        <dt className="text-xs text-muted-foreground">Registro</dt>
                        <dd className="font-mono text-xs font-medium text-foreground">{trip.id.slice(-8).toUpperCase()}</dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">Solicitudes atendidas</dt>
                        <dd className="font-medium tabular-nums text-foreground">{trip.servedRequestsCount}</dd>
                    </div>
                    <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Clientes</dt>
                        <dd className="break-words font-medium text-foreground">{clientNames.join(', ') || '—'}</dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">Sitio de disposición</dt>
                        <dd className="font-medium text-foreground">{siteName}</dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">Conductor</dt>
                        <dd className="font-medium text-foreground">{driverName ?? '—'}</dd>
                    </div>
                    <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Residuos</dt>
                        <dd className="break-words font-medium text-foreground">{wasteNames.join(', ') || '—'}</dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">Fecha y hora de entrada</dt>
                        <dd className="font-medium tabular-nums text-foreground">
                            {trip.entryAt ? `${formatDateOnly(trip.entryAt.slice(0, 10))} ${formatWeighingTime(trip.entryAt)}` : '—'}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">Peso lleno</dt>
                        <dd className="font-medium tabular-nums text-foreground">{formatWeightKg(entryWeight)}</dd>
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
                    onRead={vehicle?.requiresWeighing ? () => readScale.mutate() : undefined}
                    reading={readScale.isPending}
                    readDisabled={!selectedScale || !isOnline}
                />

                <div className="grid gap-2">
                    <Label htmlFor="weighing-exit-at">Fecha y hora de salida</Label>
                    <Input
                        id="weighing-exit-at"
                        type="datetime-local"
                        value={exitAtInput}
                        onChange={(e) => {
                            setExitAtInput(e.target.value);
                            setExitAtEdited(true);
                        }}
                        aria-describedby="weighing-exit-at-status"
                    />
                    <p
                        id="weighing-exit-at-status"
                        aria-live="polite"
                        className={cn('flex items-center gap-1 text-xs', exitBeforeEntry ? 'text-destructive' : 'text-muted-foreground')}
                    >
                        {exitBeforeEntry ? (
                            <>
                                <AlertTriangle className="size-3" aria-hidden="true" />
                                La salida es anterior a la entrada: se guardará y quedará marcada como “Revisar fechas”.
                            </>
                        ) : (
                            <>
                                <CheckCircle2 className="size-3" aria-hidden="true" />
                                Fechas consistentes: la salida es igual o posterior a la entrada.
                            </>
                        )}
                    </p>
                </div>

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
                        {save.isPending ? 'Registrando…' : 'Registrar pesaje vacío'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
