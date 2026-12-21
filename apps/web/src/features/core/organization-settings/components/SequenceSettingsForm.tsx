import { useMemo, useState, type FormEvent } from 'react';
import {
    SEQUENCE_KEYS,
    SEQUENCE_NAMES,
    formatSequenceCode,
    nextSequenceValue,
    sequencesSettingsSchema,
    type SequenceFormat,
    type SequenceKey,
    type SequencesSettings,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Skeleton } from '../../../../components/ui/skeleton';
import {
    useOrganizationSettings,
    useSequenceCounters,
    useUpdateOrganizationSettings,
} from '../api/organization-settings';

export function SequenceSettingsForm() {
    const { data, isPending, error } = useOrganizationSettings('SEQUENCES');

    if (isPending) {
        return (
            <div className="flex flex-col gap-3">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-32 w-full" />
            </div>
        );
    }
    if (error || !data) {
        return (
            <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>
                    {(error as ApiError | null)?.message ?? 'No se pudieron cargar los consecutivos.'}
                </AlertDescription>
            </Alert>
        );
    }
    return <SequenceSettingsFields initial={data} />;
}

function SequenceSettingsFields({ initial }: { initial: SequencesSettings }) {
    const isOnline = useOnlineStatus();
    const { can, hasModule } = usePermissions();
    const update = useUpdateOrganizationSettings('SEQUENCES');
    const counters = useSequenceCounters().data;
    const [form, setForm] = useState<SequencesSettings>(initial);
    const [error, setError] = useState<string | null>(null);
    const canUpdate = can('organizationSettings', 'updateSequences');

    const visibleKeys = useMemo(
        () =>
            SEQUENCE_KEYS.filter((key) => {
                if (key === 'proposalFolio') return hasModule('RECEIVING');
                if (key === 'weighingTicket') return hasModule('WEIGHING');
                return true;
            }),
        [hasModule],
    );

    function updateFormat(key: SequenceKey, patch: Partial<SequenceFormat>) {
        setForm((current) => ({
            ...current,
            [key]: { ...current[key], ...patch },
        }));
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        const parsed = sequencesSettingsSchema.safeParse(form);
        if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? 'Revisa la configuración de los consecutivos.');
            return;
        }
        setError(null);
        update.mutate(parsed.data, {
            onSuccess: () => toast.success('Consecutivos guardados.'),
        });
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {(error || update.error) && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {error ?? (update.error as ApiError | null)?.message ?? 'No se pudieron guardar los consecutivos.'}
                    </AlertDescription>
                </Alert>
            )}
            <Alert>
                <AlertDescription>
                    Cambiar el formato no modifica los códigos que ya se emitieron.
                </AlertDescription>
            </Alert>
            <div className="grid gap-4 lg:grid-cols-2">
                {visibleKeys.map((key) => {
                    const format = form[key];
                    const disabled = !canUpdate || update.isPending;
                    const isTicket = key === 'weighingTicket';
                    const preview = formatSequenceCode(format, nextSequenceValue(format, counters?.[key]));
                    return (
                        <section key={key} className="flex flex-col gap-4 rounded-lg border border-border p-4">
                            <div>
                                <h2 className="text-sm font-medium text-foreground">{SEQUENCE_NAMES[key]}</h2>
                                <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                                    Siguiente código: {preview}
                                </p>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <div className="grid gap-2">
                                    <Label htmlFor={`sequence-${key}-prefix`}>Prefijo</Label>
                                    <Input
                                        id={`sequence-${key}-prefix`}
                                        value={format.prefix}
                                        disabled={disabled}
                                        maxLength={10}
                                        autoComplete="off"
                                        placeholder="Sin prefijo"
                                        onChange={(event) =>
                                            updateFormat(key, {
                                                prefix: event.target.value
                                                    .toUpperCase()
                                                    .replace(/[^A-Z0-9]/g, '')
                                                    .slice(0, 10),
                                            })
                                        }
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor={`sequence-${key}-digits`}>Dígitos</Label>
                                    <Input
                                        id={`sequence-${key}-digits`}
                                        type="number"
                                        min={isTicket ? 1 : 3}
                                        max={10}
                                        step={1}
                                        disabled={disabled}
                                        value={format.digits}
                                        onChange={(event) =>
                                            updateFormat(key, { digits: Number(event.target.value) })
                                        }
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor={`sequence-${key}-startAt`}>Número inicial</Label>
                                    <Input
                                        id={`sequence-${key}-startAt`}
                                        type="number"
                                        min={1}
                                        step={1}
                                        disabled={disabled}
                                        value={format.startAt}
                                        onChange={(event) =>
                                            updateFormat(key, { startAt: Number(event.target.value) })
                                        }
                                    />
                                </div>
                            </div>
                            {!isTicket && (
                                <div className="flex flex-wrap gap-x-6 gap-y-2">
                                    <div className="flex items-center gap-2">
                                        <Checkbox
                                            id={`sequence-${key}-includeYear`}
                                            checked={format.includeYear}
                                            disabled={disabled}
                                            onCheckedChange={(checked) => {
                                                const includeYear = checked === true;
                                                updateFormat(key, {
                                                    includeYear,
                                                    resetYearly: includeYear ? format.resetYearly : false,
                                                });
                                            }}
                                        />
                                        <Label htmlFor={`sequence-${key}-includeYear`} className="font-normal">
                                            Incluir año
                                        </Label>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Checkbox
                                            id={`sequence-${key}-resetYearly`}
                                            checked={format.resetYearly}
                                            disabled={disabled || !format.includeYear}
                                            onCheckedChange={(checked) =>
                                                updateFormat(key, { resetYearly: checked === true })
                                            }
                                        />
                                        <Label htmlFor={`sequence-${key}-resetYearly`} className="font-normal">
                                            Reiniciar cada año
                                        </Label>
                                    </div>
                                </div>
                            )}
                        </section>
                    );
                })}
            </div>
            {canUpdate && (
                <div className="flex justify-end">
                    <Button type="submit" disabled={update.isPending || !isOnline}>
                        {update.isPending ? 'Guardando…' : 'Guardar consecutivos'}
                    </Button>
                </div>
            )}
        </form>
    );
}
