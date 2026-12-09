import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { scaleAgentSettingsSchema, type ScaleAgentSettings } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { ApiError } from '../../../../lib/api-client';
import { updateWeighingSettings, weighingSettingsQueryKey, weighingSettingsQueryOptions } from '../../../../lib/weighing';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Textarea } from '../../../../components/ui/textarea';

export function ScaleAgentSettingsForm({ onDone }: { onDone: () => void }) {
    const { data: settings, isPending } = useQuery(weighingSettingsQueryOptions());

    return (
        <>
            <DialogHeader>
                <DialogTitle>Conexión del agente de báscula</DialogTitle>
                <DialogDescription>
                    Dirección del aplicativo de Realtech instalado en el equipo de la báscula. Cada equipo lee solo su
                    báscula; la báscula se identifica por su código.
                </DialogDescription>
            </DialogHeader>
            {isPending || !settings ? (
                <div className="flex flex-col gap-3">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-20 w-full" />
                </div>
            ) : (
                <ScaleAgentFields initial={settings.scaleAgent} onDone={onDone} />
            )}
        </>
    );
}

function ScaleAgentFields({ initial, onDone }: { initial: ScaleAgentSettings; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [url, setUrl] = useState(initial.url ?? '');
    const [request, setRequest] = useState(initial.request ?? '');
    const [aesKey, setAesKey] = useState(initial.aesKey ?? '');
    const [aesIv, setAesIv] = useState(initial.aesIv ?? '');
    const [urlError, setUrlError] = useState<string | null>(null);

    const save = useMutation({
        mutationFn: (scaleAgent: ScaleAgentSettings) => updateWeighingSettings({ scaleAgent }),
        onSuccess: (next) => {
            queryClient.setQueryData(weighingSettingsQueryKey, next);
            toast.success('Conexión del agente guardada.');
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const parsed = scaleAgentSettingsSchema.safeParse({
            url: url.trim() ? url.trim() : null,
            request: request.trim() ? request : null,
            aesKey: aesKey.trim() ? aesKey.trim() : null,
            aesIv: aesIv.trim() ? aesIv.trim() : null,
        });
        if (!parsed.success) {
            setUrlError(parsed.error.issues[0]?.message ?? 'Revisa la URL del agente.');
            return;
        }
        setUrlError(null);
        save.mutate({
            url: parsed.data.url,
            request: parsed.data.request,
            aesKey: parsed.data.aesKey ?? null,
            aesIv: parsed.data.aesIv ?? null,
        });
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {save.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(save.error as ApiError).message ?? 'No se pudo guardar la conexión del agente.'}
                    </AlertDescription>
                </Alert>
            )}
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
                        setUrlError(null);
                    }}
                    aria-invalid={!!urlError}
                    aria-describedby={urlError ? 'scale-agent-url-error' : 'scale-agent-url-hint'}
                />
                {urlError ? (
                    <p id="scale-agent-url-error" className="text-xs text-destructive">
                        {urlError}
                    </p>
                ) : (
                    <p id="scale-agent-url-hint" className="text-xs text-muted-foreground">
                        Usa localhost: el navegador se conecta al agente del mismo equipo. Déjala vacía para desactivar
                        la lectura automática.
                    </p>
                )}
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
                    aria-describedby="scale-agent-request-hint"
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
                    Las entrega Realtech para descifrar el peso y el código de báscula. Déjalas vacías si el agente
                    envía el peso sin cifrar.
                </p>
            </div>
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
