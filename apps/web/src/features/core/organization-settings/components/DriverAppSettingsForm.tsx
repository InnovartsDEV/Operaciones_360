import { useState, type FormEvent } from 'react';
import {
    driverAppSettingsSchema,
    type DriverAppChecklistItem,
    type DriverAppRequirementMode,
    type DriverAppSettings,
} from '@repo/shared';
import { AlertCircle, ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { Skeleton } from '../../../../components/ui/skeleton';
import { useOrganizationSettings, useUpdateOrganizationSettings } from '../api/organization-settings';

const MODE_OPTIONS: { value: DriverAppRequirementMode; label: string }[] = [
    { value: 'hidden', label: 'Oculto' },
    { value: 'optional', label: 'Opcional' },
    { value: 'required', label: 'Obligatorio' },
];

const PROOF_NAME_OPTIONS: { value: DriverAppSettings['proofOfDelivery']['name']; label: string }[] = [
    { value: 'optional', label: 'Opcional' },
    { value: 'required', label: 'Obligatorio' },
];

function copySettings(settings: DriverAppSettings): DriverAppSettings {
    return {
        ...settings,
        document: { ...settings.document },
        photos: { ...settings.photos },
        proofOfDelivery: { ...settings.proofOfDelivery },
        checklist: settings.checklist.map((item) => ({ ...item })),
    };
}

export function DriverAppSettingsForm() {
    const { data, isPending, error } = useOrganizationSettings('DRIVER_APP');

    if (isPending) {
        return (
            <div className="flex flex-col gap-3">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-48 w-full" />
            </div>
        );
    }
    if (error || !data) {
        return (
            <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>
                    {(error as ApiError | null)?.message ?? 'No se pudieron cargar los ajustes de la app del conductor.'}
                </AlertDescription>
            </Alert>
        );
    }
    return <DriverAppSettingsFields initial={data} />;
}

function DriverAppSettingsFields({ initial }: { initial: DriverAppSettings }) {
    const { can } = usePermissions();
    const update = useUpdateOrganizationSettings('DRIVER_APP');
    const [form, setForm] = useState<DriverAppSettings>(() => copySettings(initial));
    const [error, setError] = useState<string | null>(null);
    const canUpdate = can('organizationSettings', 'updateDriverApp');
    const disabled = !canUpdate || update.isPending;

    function patch(changes: Partial<DriverAppSettings>) {
        setForm((current) => ({ ...current, ...changes }));
    }

    function updateChecklistItem(index: number, changes: Partial<DriverAppChecklistItem>) {
        setForm((current) => ({
            ...current,
            checklist: current.checklist.map((item, itemIndex) =>
                itemIndex === index ? { ...item, ...changes } : item,
            ),
        }));
    }

    function addChecklistItem() {
        setForm((current) => {
            let suffix = current.checklist.length + 1;
            let key = `item_${suffix}`;
            const keys = new Set(current.checklist.map((item) => item.key));
            while (keys.has(key)) {
                suffix += 1;
                key = `item_${suffix}`;
            }
            return { ...current, checklist: [...current.checklist, { key, label: '' }] };
        });
    }

    function removeChecklistItem(index: number) {
        setForm((current) => ({
            ...current,
            checklist: current.checklist.filter((_, itemIndex) => itemIndex !== index),
        }));
    }

    function moveChecklistItem(index: number, offset: number) {
        setForm((current) => {
            const target = index + offset;
            if (target < 0 || target >= current.checklist.length) return current;
            const checklist = [...current.checklist];
            const [item] = checklist.splice(index, 1);
            checklist.splice(target, 0, item);
            return { ...current, checklist };
        });
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        const parsed = driverAppSettingsSchema.safeParse(form);
        if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? 'Revisa la configuración de la app del conductor.');
            return;
        }
        setError(null);
        update.mutate(parsed.data, {
            onSuccess: () => toast.success('App del conductor guardada.'),
        });
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {(error || update.error) && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {error ??
                            (update.error as ApiError | null)?.message ??
                            'No se pudieron guardar los ajustes de la app del conductor.'}
                    </AlertDescription>
                </Alert>
            )}

            <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
                <div>
                    <h2 className="text-sm font-medium text-foreground">Lista de salida</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        Puntos que el conductor confirma antes de salir a ruta.
                    </p>
                </div>
                <div className="flex flex-col gap-3">
                    {form.checklist.map((item, index) => (
                        <div key={`${index}-${item.key}`} className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-end">
                            <div className="grid flex-1 gap-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
                                <div className="grid gap-1.5">
                                    <Label htmlFor={`checklist-key-${index}`}>Clave</Label>
                                    <Input
                                        id={`checklist-key-${index}`}
                                        value={item.key}
                                        disabled={disabled}
                                        maxLength={30}
                                        autoComplete="off"
                                        onChange={(event) =>
                                            updateChecklistItem(index, { key: event.target.value.trim() })
                                        }
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor={`checklist-label-${index}`}>Etiqueta</Label>
                                    <Input
                                        id={`checklist-label-${index}`}
                                        value={item.label}
                                        disabled={disabled}
                                        maxLength={60}
                                        onChange={(event) => updateChecklistItem(index, { label: event.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="flex items-center gap-1 sm:pb-0.5">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    disabled={disabled || index === 0}
                                    onClick={() => moveChecklistItem(index, -1)}
                                    title="Subir"
                                >
                                    <ArrowUp />
                                    <span className="sr-only">Subir {item.label || item.key}</span>
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    disabled={disabled || index === form.checklist.length - 1}
                                    onClick={() => moveChecklistItem(index, 1)}
                                    title="Bajar"
                                >
                                    <ArrowDown />
                                    <span className="sr-only">Bajar {item.label || item.key}</span>
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="text-destructive hover:text-destructive"
                                    disabled={disabled || form.checklist.length <= 1}
                                    onClick={() => removeChecklistItem(index)}
                                    title="Quitar"
                                >
                                    <Trash2 />
                                    <span className="sr-only">Quitar {item.label || item.key}</span>
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    disabled={disabled || form.checklist.length >= 10}
                    onClick={addChecklistItem}
                >
                    <Plus />
                    Agregar punto
                </Button>
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
                <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
                    <div>
                        <h2 className="text-sm font-medium text-foreground">Documento de la parada</h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Número de manifiesto, remesa u otro soporte que pide la app.
                        </p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="driver-document-mode">Modo</Label>
                            <Select
                                value={form.document.mode}
                                disabled={disabled}
                                onValueChange={(value) =>
                                    patch({ document: { ...form.document, mode: value as DriverAppRequirementMode } })
                                }
                            >
                                <SelectTrigger id="driver-document-mode">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {MODE_OPTIONS.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                            {option.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="driver-document-label">Nombre del campo</Label>
                            <Input
                                id="driver-document-label"
                                value={form.document.label}
                                disabled={disabled}
                                maxLength={40}
                                onChange={(event) => patch({ document: { ...form.document, label: event.target.value } })}
                            />
                        </div>
                    </div>
                </section>

                <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
                    <div>
                        <h2 className="text-sm font-medium text-foreground">Productos y fotos</h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Qué se registra al completar la parada.
                        </p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="driver-items-mode">Productos</Label>
                            <Select
                                value={form.items}
                                disabled={disabled}
                                onValueChange={(value) => patch({ items: value as DriverAppRequirementMode })}
                            >
                                <SelectTrigger id="driver-items-mode">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {MODE_OPTIONS.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                            {option.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="driver-photos-min">Mínimo de fotos</Label>
                            <Input
                                id="driver-photos-min"
                                type="number"
                                min={0}
                                max={5}
                                step={1}
                                disabled={disabled}
                                value={form.photos.min}
                                onChange={(event) => patch({ photos: { min: Number(event.target.value) } })}
                            />
                        </div>
                    </div>
                </section>
            </div>

            <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
                <div>
                    <h2 className="text-sm font-medium text-foreground">Prueba de entrega</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        Datos de quien recibe el servicio y su firma.
                    </p>
                </div>
                <label className="flex w-fit cursor-pointer items-center gap-2">
                    <Checkbox
                        checked={form.proofOfDelivery.enabled}
                        disabled={disabled}
                        onCheckedChange={(checked) =>
                            patch({ proofOfDelivery: { ...form.proofOfDelivery, enabled: checked === true } })
                        }
                    />
                    <span className="text-sm text-foreground">Pedir prueba de entrega</span>
                </label>
                <div className="grid gap-4 sm:grid-cols-3">
                    <div className="grid gap-2">
                        <Label htmlFor="driver-proof-name">Nombre</Label>
                        <Select
                            value={form.proofOfDelivery.name}
                            disabled={disabled || !form.proofOfDelivery.enabled}
                            onValueChange={(value) =>
                                patch({
                                    proofOfDelivery: {
                                        ...form.proofOfDelivery,
                                        name: value as DriverAppSettings['proofOfDelivery']['name'],
                                    },
                                })
                            }
                        >
                            <SelectTrigger id="driver-proof-name">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {PROOF_NAME_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="driver-proof-document">Documento</Label>
                        <Select
                            value={form.proofOfDelivery.document}
                            disabled={disabled || !form.proofOfDelivery.enabled}
                            onValueChange={(value) =>
                                patch({
                                    proofOfDelivery: {
                                        ...form.proofOfDelivery,
                                        document: value as DriverAppRequirementMode,
                                    },
                                })
                            }
                        >
                            <SelectTrigger id="driver-proof-document">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {MODE_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="driver-proof-signature">Firma</Label>
                        <Select
                            value={form.proofOfDelivery.signature}
                            disabled={disabled || !form.proofOfDelivery.enabled}
                            onValueChange={(value) =>
                                patch({
                                    proofOfDelivery: {
                                        ...form.proofOfDelivery,
                                        signature: value as DriverAppRequirementMode,
                                    },
                                })
                            }
                        >
                            <SelectTrigger id="driver-proof-signature">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {MODE_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
            </section>

            {canUpdate && (
                <div className="flex justify-end">
                    <Button type="submit" disabled={update.isPending}>
                        {update.isPending ? 'Guardando…' : 'Guardar cambios'}
                    </Button>
                </div>
            )}
        </form>
    );
}
