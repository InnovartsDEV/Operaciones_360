import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    SCALE_READER_MODE_LABEL,
    SCALE_SERIAL_PARITY_LABEL,
    scaleAgentSettingsSchema,
    scaleSerialSettingsSchema,
    type OrganizationWeighingSettings,
    type Scale,
    type ScaleAgentSettings,
    type ScaleReaderMode,
    type ScaleSerialParity,
    type ScaleSerialSettings,
} from '@repo/shared';
import { AlertCircle, Cable, Unplug } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '../../../../lib/api-client';
import { cn } from '../../../../lib/utils';
import { updateWeighingSettings, weighingSettingsQueryKey, weighingSettingsQueryOptions } from '../../../../lib/weighing';
import {
    describeSerialBinding,
    getSerialBinding,
    isWebSerialSupported,
    pairSerialPort,
    readSerialWeight,
    unpairSerialPort,
    type SerialPortBinding,
} from '../../../../lib/scale-serial';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { RadioGroup, RadioGroupItem } from '../../../../components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Textarea } from '../../../../components/ui/textarea';
import { scalesQueryKey } from '../../scales/components/ScaleForm';

const READER_HINT: Record<ScaleReaderMode, string> = {
    agent: 'El navegador se conecta al aplicativo instalado en el equipo de la báscula.',
    serial: 'El navegador lee el puerto COM directamente (Chrome o Edge). El agente debe estar cerrados.',
};

const BAUD_RATES = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];

export function ScaleAgentSettingsForm({ onDone }: { onDone: () => void }) {
    const { data: settings, isPending } = useQuery(weighingSettingsQueryOptions());

    return (
        <>
            <DialogHeader>
                <DialogTitle>Conexión de báscula</DialogTitle>
                <DialogDescription>
                    Cómo lee el peso el equipo de la báscula. Cada equipo lee solo su báscula; la báscula se identifica
                    por su código.
                </DialogDescription>
            </DialogHeader>
            {isPending || !settings ? (
                <div className="flex flex-col gap-3">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-20 w-full" />
                </div>
            ) : (
                <ScaleConnectionFields initial={settings} onDone={onDone} />
            )}
        </>
    );
}

function ScaleConnectionFields({ initial, onDone }: { initial: OrganizationWeighingSettings; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [mode, setMode] = useState<ScaleReaderMode>(initial.scaleReader);
    const [url, setUrl] = useState(initial.scaleAgent.url ?? '');
    const [request, setRequest] = useState(initial.scaleAgent.request ?? '');
    const [aesKey, setAesKey] = useState(initial.scaleAgent.aesKey ?? '');
    const [aesIv, setAesIv] = useState(initial.scaleAgent.aesIv ?? '');
    const [baudRate, setBaudRate] = useState(String(initial.scaleSerial.baudRate));
    const [dataBits, setDataBits] = useState<7 | 8>(initial.scaleSerial.dataBits);
    const [stopBits, setStopBits] = useState<1 | 2>(initial.scaleSerial.stopBits);
    const [parity, setParity] = useState<ScaleSerialParity>(initial.scaleSerial.parity);
    const [command, setCommand] = useState(initial.scaleSerial.command ?? '');
    const [stableReadings, setStableReadings] = useState(String(initial.scaleSerial.stableReadings));
    const [formError, setFormError] = useState<string | null>(null);

    const save = useMutation({
        mutationFn: (input: {
            scaleReader: ScaleReaderMode;
            scaleAgent: ScaleAgentSettings;
            scaleSerial: ScaleSerialSettings;
        }) => updateWeighingSettings(input),
        onSuccess: (next) => {
            queryClient.setQueryData(weighingSettingsQueryKey, next);
            toast.success('Conexión de báscula guardada.');
            onDone();
        },
    });

    function parseSerial(): ScaleSerialSettings | string {
        const parsed = scaleSerialSettingsSchema.safeParse({
            baudRate,
            dataBits,
            stopBits,
            parity,
            command: command.length ? command : null,
            stableReadings,
        });
        if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Revisa los datos del puerto.';
        return parsed.data;
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const agent = scaleAgentSettingsSchema.safeParse({
            url: url.trim() ? url.trim() : null,
            request: request.trim() ? request : null,
            aesKey: aesKey.trim() ? aesKey.trim() : null,
            aesIv: aesIv.trim() ? aesIv.trim() : null,
        });
        if (!agent.success) {
            setFormError(agent.error.issues[0]?.message ?? 'Revisa la URL del agente.');
            return;
        }
        const serial = parseSerial();
        if (typeof serial === 'string') {
            setFormError(serial);
            return;
        }
        setFormError(null);
        save.mutate({
            scaleReader: mode,
            scaleAgent: {
                url: agent.data.url,
                request: agent.data.request,
                aesKey: agent.data.aesKey ?? null,
                aesIv: agent.data.aesIv ?? null,
            },
            scaleSerial: serial,
        });
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {(save.error || formError) && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {formError ?? (save.error as ApiError).message ?? 'No se pudo guardar la conexión de báscula.'}
                    </AlertDescription>
                </Alert>
            )}

            <fieldset>
                <legend className="mb-2 text-sm font-medium">Método de lectura</legend>
                <RadioGroup
                    value={mode}
                    onValueChange={(value) => setMode(value as ScaleReaderMode)}
                    className="grid gap-2 sm:grid-cols-2"
                >
                    {(Object.keys(SCALE_READER_MODE_LABEL) as ScaleReaderMode[]).map((option) => {
                        const id = `scale-reader-${option}`;
                        return (
                            <Label
                                key={option}
                                htmlFor={id}
                                className={cn(
                                    'flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal transition-colors',
                                    mode === option ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/40',
                                )}
                            >
                                <RadioGroupItem id={id} value={option} className="mt-0.5" />
                                <span className="flex flex-col gap-1">
                                    <span className="text-sm font-medium">{SCALE_READER_MODE_LABEL[option]}</span>
                                    <span className="text-xs text-muted-foreground">{READER_HINT[option]}</span>
                                </span>
                            </Label>
                        );
                    })}
                </RadioGroup>
            </fieldset>

            {mode === 'agent' ? (
                <>
                    <div className="grid gap-2">
                        <Label htmlFor="scale-agent-url">URL del agente</Label>
                        <Input
                            id="scale-agent-url"
                            placeholder="ws://localhost:PUERTO"
                            autoComplete="off"
                            spellCheck={false}
                            className="font-mono"
                            value={url}
                            onChange={(e) => {
                                setUrl(e.target.value);
                                setFormError(null);
                            }}
                            aria-describedby="scale-agent-url-hint"
                        />
                        <p id="scale-agent-url-hint" className="text-xs text-muted-foreground">
                            Usa localhost: el navegador se conecta al agente del mismo equipo. Déjala vacía para
                            desactivar la lectura automática.
                        </p>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="scale-agent-request">Mensaje de lectura</Label>
                        <Textarea
                            id="scale-agent-request"
                            rows={3}
                            placeholder={'{"type":"obtener_peso"}'}
                            spellCheck={false}
                            className="font-mono text-xs"
                            value={request}
                            onChange={(e) => setRequest(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="scale-agent-aes-key">Llave AES</Label>
                            <Input
                                id="scale-agent-aes-key"
                                autoComplete="off"
                                spellCheck={false}
                                className="font-mono text-xs"
                                value={aesKey}
                                onChange={(e) => setAesKey(e.target.value)}
                                aria-describedby="scale-agent-aes-hint"
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="scale-agent-aes-iv">IV AES</Label>
                            <Input
                                id="scale-agent-aes-iv"
                                autoComplete="off"
                                spellCheck={false}
                                className="font-mono text-xs"
                                value={aesIv}
                                onChange={(e) => setAesIv(e.target.value)}
                                aria-describedby="scale-agent-aes-hint"
                            />
                        </div>
                        <p id="scale-agent-aes-hint" className="text-xs text-muted-foreground sm:col-span-2">
                            Las entrega el agente para descifrar el peso y el código de báscula. Déjalas vacías si el
                            agente envía el peso sin cifrar.
                        </p>
                    </div>
                </>
            ) : (
                <>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="scale-serial-baud">Velocidad (baudios)</Label>
                            <Select value={baudRate} onValueChange={setBaudRate}>
                                <SelectTrigger id="scale-serial-baud" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {BAUD_RATES.map((rate) => (
                                        <SelectItem key={rate} value={String(rate)}>
                                            {rate}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="scale-serial-parity">Paridad</Label>
                            <Select value={parity} onValueChange={(value) => setParity(value as ScaleSerialParity)}>
                                <SelectTrigger id="scale-serial-parity" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(Object.keys(SCALE_SERIAL_PARITY_LABEL) as ScaleSerialParity[]).map((option) => (
                                        <SelectItem key={option} value={option}>
                                            {SCALE_SERIAL_PARITY_LABEL[option]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="scale-serial-data-bits">Bits de datos</Label>
                            <Select value={String(dataBits)} onValueChange={(value) => setDataBits(value === '7' ? 7 : 8)}>
                                <SelectTrigger id="scale-serial-data-bits" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="8">8</SelectItem>
                                    <SelectItem value="7">7</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="scale-serial-stop-bits">Bits de parada</Label>
                            <Select value={String(stopBits)} onValueChange={(value) => setStopBits(value === '2' ? 2 : 1)}>
                                <SelectTrigger id="scale-serial-stop-bits" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="1">1</SelectItem>
                                    <SelectItem value="2">2</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="scale-serial-command">Comando de lectura</Label>
                            <Input
                                id="scale-serial-command"
                                autoComplete="off"
                                spellCheck={false}
                                className="font-mono text-xs"
                                placeholder="Vacío si envía continuo"
                                value={command}
                                onChange={(e) => setCommand(e.target.value)}
                                aria-describedby="scale-serial-command-hint"
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="scale-serial-stable">Lecturas iguales para aceptar</Label>
                            <Input
                                id="scale-serial-stable"
                                inputMode="numeric"
                                value={stableReadings}
                                onChange={(e) => setStableReadings(e.target.value)}
                            />
                        </div>
                        <p id="scale-serial-command-hint" className="text-xs text-muted-foreground sm:col-span-2">
                            Si el indicador solo responde a un comando, escríbelo aquí (admite \r, \n y \xHH, por
                            ejemplo <span className="font-mono">P\r\n</span>). Los datos del puerto se ven en el manual
                            del indicador o con PuTTY.
                        </p>
                    </div>
                    <SerialDeviceSection parseSerial={parseSerial} />
                </>
            )}

            <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="ghost" onClick={onDone}>
                    Cancelar
                </Button>
                <Button type="submit" disabled={save.isPending || !isOnline}>
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </Button>
            </div>
        </form>
    );
}

function SerialDeviceSection({ parseSerial }: { parseSerial: () => ScaleSerialSettings | string }) {
    const supported = isWebSerialSupported();
    const [binding, setBinding] = useState<SerialPortBinding | null>(() => getSerialBinding());
    const [scaleCode, setScaleCode] = useState(binding?.code ?? '');
    const [frames, setFrames] = useState<string[]>([]);
    const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

    const { data: scales } = useQuery({
        queryKey: scalesQueryKey,
        queryFn: () => apiClient.get<Scale[]>('/api/scales'),
    });

    const pair = useMutation({
        mutationFn: () => pairSerialPort(scaleCode),
        onSuccess: (next) => {
            setBinding(next);
            setTestResult(null);
            toast.success(`Puerto vinculado a la báscula ${next.code} en este equipo.`);
        },
        onError: (error) => {
            if (error instanceof DOMException && error.name === 'NotFoundError') return;
            toast.error((error as Error).message ?? 'No se pudo vincular el puerto.');
        },
    });

    const unpair = useMutation({
        mutationFn: unpairSerialPort,
        onSuccess: () => {
            setBinding(null);
            setTestResult(null);
            toast.success('Puerto desvinculado de este equipo.');
        },
    });

    const test = useMutation({
        mutationFn: async () => {
            const settings = parseSerial();
            if (typeof settings === 'string') throw new Error(settings);
            setFrames([]);
            setTestResult(null);
            return readSerialWeight(settings, (frame) => setFrames((prev) => [...prev, frame].slice(-8)));
        },
        onSuccess: (result) => setTestResult({ ok: true, text: `Peso leído: ${result.weight} kg` }),
        onError: (error) => setTestResult({ ok: false, text: (error as Error).message }),
    });

    if (!supported) {
        return (
            <Alert>
                <AlertCircle />
                <AlertDescription>
                    Este navegador no permite leer el puerto serie. En el equipo de la báscula usa Google Chrome o
                    Microsoft Edge.
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <section className="flex flex-col gap-3 rounded-lg border p-3" aria-labelledby="scale-serial-device-title">
            <div className="flex flex-col gap-1">
                <h3 id="scale-serial-device-title" className="text-sm font-medium">
                    Este equipo
                </h3>
                <p className="text-xs text-muted-foreground">
                    {binding
                        ? `Vinculado a la báscula ${binding.code} (${describeSerialBinding(binding)}).`
                        : 'Sin puerto vinculado. Hazlo desde el equipo de la báscula, con el cable conectado.'}
                </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
                <div className="grid min-w-40 flex-1 gap-2">
                    <Label htmlFor="scale-serial-code">Báscula de este equipo</Label>
                    <Select value={scaleCode} onValueChange={setScaleCode}>
                        <SelectTrigger id="scale-serial-code" className="w-full">
                            <SelectValue placeholder="Selecciona la báscula" />
                        </SelectTrigger>
                        <SelectContent>
                            {(scales ?? []).map((scale) => (
                                <SelectItem key={scale.id} value={scale.code}>
                                    {scale.code} · {scale.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    disabled={!scaleCode || pair.isPending}
                    onClick={() => pair.mutate()}
                >
                    <Cable />
                    {binding ? 'Cambiar puerto' : 'Vincular puerto'}
                </Button>
                {binding && (
                    <Button type="button" variant="ghost" disabled={unpair.isPending} onClick={() => unpair.mutate()}>
                        <Unplug />
                        Desvincular
                    </Button>
                )}
            </div>
            {binding && (
                <div className="flex flex-col gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        className="self-start"
                        disabled={test.isPending}
                        onClick={() => test.mutate()}
                    >
                        {test.isPending ? 'Leyendo…' : 'Probar lectura'}
                    </Button>
                    {frames.length > 0 && (
                        <pre className="max-h-40 overflow-auto rounded-md bg-muted p-2 font-mono text-xs">
                            {frames.join('\n')}
                        </pre>
                    )}
                    {testResult && (
                        <p className={cn('text-xs', testResult.ok ? 'text-primary' : 'text-destructive')} role="status">
                            {testResult.text}
                        </p>
                    )}
                </div>
            )}
        </section>
    );
}
