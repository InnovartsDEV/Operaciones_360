import { bogotaNow, fromBogotaInput } from '@/lib/date-time';
import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    computeTripNetWeight,
    DISPOSAL_OVER_CAPACITY_MESSAGE_PREFIX,
    exitWeightError,
    formatWeightInput,
    isExitBeforeEntry,
    parseWeightInput,
    registerExitSchema,
    type DisposalTrip,
    type RegisterExit,
    type Scale,
} from '@repo/shared';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { formatDateOnly } from '../../../../lib/date-only';
import { formatWeighingTime, formatWeightKg, readScaleWeight, weighingKeys } from '../../../../lib/weighing';
import { presentTicket } from '../lib/weighing-ticket';
import { useWasteTypesByIds } from '../../../tms/items/lib/waste-types';
import { useDrivers } from '../../../tms/scheduling';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { Alert, AlertDescription, AlertTitle } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { cn } from '@/lib/utils';
import { ScaleSelectField, WeightField } from './weighing-fields';
import { WeighingDialogFrame } from './weighing-dialog-frame';
import { OnlineButton } from '@/components/OnlineButton';

function toLocalInput(date: Date): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function WeighingExitForm({
    trip,
    scales,
    onDone,
}: {
    trip: DisposalTrip;
    scales: Scale[];
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const activeScales = useMemo(() => scales.filter((scale) => scale.active), [scales]);
    const [scaleId, setScaleId] = useState(() =>
        activeScales.some((scale) => scale.id === trip.entryScaleId) ? (trip.entryScaleId ?? '') : '',
    );
    const [weightInput, setWeightInput] = useState('');
    const [observations, setObservations] = useState(trip.observations ?? '');
    const [submitted, setSubmitted] = useState(false);
    const [exitAtInput, setExitAtInput] = useState(() => toLocalInput(bogotaNow()));
    const [exitAtEdited, setExitAtEdited] = useState(false);
    const [overCapacity, setOverCapacity] = useState<{ message: string; weightInput: string } | null>(null);
    const { data: drivers } = useDrivers();
    const wasteTypes = useWasteTypesByIds(trip.entries.map((entry) => entry.wasteTypeId));
    const selectedScale = activeScales.find((scale) => scale.id === scaleId) ?? null;
    const exitWeight = parseWeightInput(weightInput);
    const entryWeight = trip.entryWeight;
    const netWeight = entryWeight !== null && exitWeight !== null ? computeTripNetWeight(entryWeight, exitWeight) : null;
    const weightError =
        exitWeight === null
            ? 'Ingresa el peso vacío registrado por la báscula'
            : exitWeightError(entryWeight, exitWeight, selectedScale?.maxCapacity ?? null);
    const exitAtDate = exitAtInput ? fromBogotaInput(exitAtInput) : null;
    const exitAtIso = exitAtDate && !Number.isNaN(exitAtDate.getTime()) ? exitAtDate.toISOString() : null;
    const exitBeforeEntry = isExitBeforeEntry(trip.entryAt, exitAtIso);
    const driverName = trip.driverId ? (drivers?.find((driver) => driver.id === trip.driverId)?.name ?? null) : null;
    const clientNames = [...new Set(trip.entries.map((entry) => entry.clientName ?? entry.generatorName))];
    const wasteNames = [
        ...new Set(
            trip.entries.map((entry) => wasteTypes.nameOf(entry.wasteTypeId) ?? entry.wasteTypeId),
        ),
    ];
    const scaleError = scaleId ? null : 'Selecciona la báscula de salida.';
    const siteName = trip.disposalSites.map((site) => site.name).join(', ') || '—';

    const save = useMutation({
        mutationFn: (body: RegisterExit) => apiClient.post<DisposalTrip>(`/api/weighings/trips/${trip.id}/exit`, body),
        onSuccess: async (updated) => {
            toast.success(`Pesaje vacío registrado — peso neto calculado correctamente (${formatWeightKg(updated.netWeight)}).`);
            await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
            onDone();
            void presentTicket(trip.id, 'exit');
        },
        onError: async (error) => {
            const apiError = error as ApiError;
            if (apiError.statusCode === 422 && apiError.message.startsWith(DISPOSAL_OVER_CAPACITY_MESSAGE_PREFIX)) {
                setOverCapacity({ message: apiError.message, weightInput });
                return;
            }
            toast.error(apiError.message ?? 'No se pudo registrar la salida.');
            if (apiError.statusCode === 409) {
                await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
                onDone();
            }
        },
    });

    const readScale = useMutation({
        mutationFn: () => readScaleWeight(selectedScale?.code ?? ''),
        onSuccess: (reading) => setWeightInput(formatWeightInput(String(reading.weight).replace(/\./g, ','))),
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
        <WeighingDialogFrame
            title="Registrar pesaje vacío"
            description={
                <>
                    Placa {trip.plate} · viaje {trip.tripNumber} del {formatDateOnly(trip.serviceDate)}. Digita el peso
                    vacío que marca la báscula; la hora de salida la toma el sistema.
                </>
            }
            onSubmit={handleSubmit}
            footer={
                <>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <OnlineButton type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Registrando…' : 'Registrar pesaje vacío'}
                    </OnlineButton>
                </>
            }
        >
                <ScaleSelectField
                    id="weighing-exit-scale"
                    label="Báscula de salida"
                    scales={activeScales}
                    value={scaleId}
                    onChange={setScaleId}
                    error={submitted ? scaleError : null}
                    emptyMessage="No hay básculas activas"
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
                    onRead={() => readScale.mutate()}
                    reading={readScale.isPending}
                    readDisabled={!selectedScale}
                />

                {overCapacity && overCapacity.weightInput === weightInput && save.variables && (
                    <Alert variant="destructive">
                        <AlertTriangle />
                        <AlertTitle>Peso neto fuera de lo esperado</AlertTitle>
                        <AlertDescription className="flex flex-col items-start gap-2">
                            <span>{overCapacity.message}</span>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={save.isPending || !isOnline}
                                onClick={() => save.variables && save.mutate({ ...save.variables, confirmOverCapacity: true })}
                            >
                                Guardar de todos modos
                            </Button>
                        </AlertDescription>
                    </Alert>
                )}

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
                        <dd className="break-words font-medium text-foreground">{siteName}</dd>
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

                <div className="grid gap-2">
                    <Label htmlFor="weighing-exit-observations">Observaciones del viaje (opcional)</Label>
                    <Textarea
                        id="weighing-exit-observations"
                        maxLength={1000}
                        value={observations}
                        onChange={(e) => setObservations(e.target.value)}
                    />
                </div>

        </WeighingDialogFrame>
    );
}
