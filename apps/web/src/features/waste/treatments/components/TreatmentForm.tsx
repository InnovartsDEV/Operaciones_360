import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    CreateTreatment,
    DisposalSite,
    Treatment,
    TreatmentWasteTypeItem,
    TreatmentWithWasteTypes,
} from '@repo/shared';
import { setTreatmentWasteTypesSchema } from '@repo/shared';
import { AlertCircle, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { codeFromName } from '../../../../lib/code-from-name';
import { disposalSitesQueryKey } from '../../../tms/disposal-sites/lib/disposal-sites';
import { STALE } from '../../../../lib/query-config';
import { WasteTypeSelect } from '../../../tms/items/components/WasteTypeSelect';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { treatmentsQueryKey } from '../../../../lib/treatment-query-keys';

const emptyForm: CreateTreatment = {
    code: '',
    name: '',
    description: null,
    active: true,
};

function toForm(treatment: Treatment): CreateTreatment {
    return {
        code: treatment.code,
        name: treatment.name,
        description: treatment.description,
        active: treatment.active,
    };
}

export function TreatmentForm({
    treatment,
    onDone,
}: {
    treatment?: TreatmentWithWasteTypes;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateTreatment>(
        treatment ? toForm(treatment) : emptyForm,
    );
    const [rows, setRows] = useState<TreatmentWasteTypeItem[]>(
        () =>
            treatment?.wasteTypes.map((link) => ({
                wasteTypeId: link.wasteTypeId,
                disposalSiteId: link.disposalSite?.id ?? '',
            })) ?? [],
    );
    const [createdId, setCreatedId] = useState<string | null>(null);
    const [validationError, setValidationError] = useState<string | null>(null);

    const sitesQuery = useQuery({
        queryKey: disposalSitesQueryKey,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
        staleTime: STALE.reference,
    });
    const activeSites = useMemo(
        () => (sitesQuery.data ?? []).filter((site) => site.active && !site.deletedAt),
        [sitesQuery.data],
    );
    const resolvedRows = useMemo(() => {
        if (!sitesQuery.data) return rows;
        const activeIds = new Set(activeSites.map((site) => site.id));
        return rows.map((row) => ({
            ...row,
            disposalSiteId: activeIds.has(row.disposalSiteId) ? row.disposalSiteId : '',
        }));
    }, [rows, activeSites, sitesQuery.data]);
    const rowsIncomplete =
        !sitesQuery.data || resolvedRows.some((row) => !row.wasteTypeId || !row.disposalSiteId);

    const save = useMutation({
        mutationFn: async (items: TreatmentWasteTypeItem[]) => {
            let id = treatment?.id ?? createdId;
            if (id) {
                await apiClient.patch<Treatment>(`/api/treatments/${id}`, form);
            } else {
                const created = await apiClient.post<Treatment>('/api/treatments', form);
                id = created.id;
                setCreatedId(id);
            }
            return apiClient.put<TreatmentWithWasteTypes>(`/api/treatments/${id}/waste-types`, {
                items,
            });
        },
        onSuccess: async () => {
            toast.success(treatment ? 'Tratamiento actualizado.' : 'Tratamiento creado.');
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: treatmentsQueryKey }),
                queryClient.invalidateQueries({ queryKey: disposalSitesQueryKey }),
            ]);
            onDone();
        },
        onError: async (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo guardar el tratamiento.');
            await queryClient.invalidateQueries({ queryKey: treatmentsQueryKey });
        },
    });

    function updateRow(index: number, patch: Partial<TreatmentWasteTypeItem>) {
        setRows(resolvedRows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    }

    function removeRow(index: number) {
        setRows(resolvedRows.filter((_, i) => i !== index));
    }

    function addRow() {
        setRows([...resolvedRows, { wasteTypeId: '', disposalSiteId: '' }]);
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const parsed = setTreatmentWasteTypesSchema.safeParse({ items: resolvedRows });
        if (!parsed.success) {
            setValidationError(parsed.error.issues[0]?.message ?? 'Revisa los tipos de residuo.');
            return;
        }
        setValidationError(null);
        save.mutate(parsed.data.items);
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{treatment ? 'Editar tratamiento' : 'Crear tratamiento'}</DialogTitle>
                <DialogDescription>
                    {treatment
                        ? 'Modifica los datos del tratamiento, sus tipos de residuo y su celda de disposición.'
                        : 'Completa los datos para crear un tratamiento.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {(validationError || save.error) && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {validationError ??
                                (save.error as ApiError).message ??
                                'No se pudo guardar el tratamiento.'}
                        </AlertDescription>
                    </Alert>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                        <Label htmlFor="treatment-code">Código</Label>
                        <Input
                            id="treatment-code"
                            required
                            value={form.code}
                            onChange={(e) => setForm({ ...form, code: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="treatment-name">Nombre</Label>
                        <Input
                            id="treatment-name"
                            required
                            value={form.name}
                            onChange={(e) => {
                                const name = e.target.value;
                                setForm((prev) => ({ ...prev, name, code: codeFromName(name) }));
                            }}
                        />
                    </div>
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="treatment-description">Descripción</Label>
                        <Textarea
                            id="treatment-description"
                            maxLength={500}
                            value={form.description ?? ''}
                            onChange={(e) =>
                                setForm({ ...form, description: e.target.value || null })
                            }
                            className="min-h-20"
                        />
                    </div>
                </div>

                <div className="grid gap-2">
                    <Label>Tipos de residuo aplicables</Label>
                    {resolvedRows.length === 0 ? (
                        <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
                            Este tratamiento aún no tiene tipos de residuo.
                        </p>
                    ) : (
                        <div className="grid gap-3">
                            <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] gap-2 text-xs font-medium text-muted-foreground sm:grid">
                                <span>Tipo de residuo</span>
                                <span>Celda de disposición</span>
                                <span />
                            </div>
                            {resolvedRows.map((row, index) => (
                                <div
                                    key={index}
                                    className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] sm:items-start"
                                >
                                    <WasteTypeSelect
                                        value={row.wasteTypeId}
                                        onChange={(id) => updateRow(index, { wasteTypeId: id })}
                                        excludeIds={resolvedRows
                                            .filter((_, i) => i !== index)
                                            .map((other) => other.wasteTypeId)
                                            .filter(Boolean)}
                                        placeholder="Tipo de residuo"
                                        searchPlaceholder="Buscar tipo de residuo…"
                                        aria-label={`Tipo de residuo ${index + 1}`}
                                    />
                                    <div className="grid gap-1">
                                        <Select
                                            value={row.disposalSiteId}
                                            onValueChange={(id) => updateRow(index, { disposalSiteId: id })}
                                        >
                                            <SelectTrigger
                                                className="w-full min-w-0"
                                                aria-label={`Celda de disposición ${index + 1}`}
                                                aria-invalid={
                                                    (!!row.wasteTypeId && !row.disposalSiteId) || undefined
                                                }
                                            >
                                                <SelectValue placeholder="Celda de disposición" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {activeSites.map((site) => (
                                                    <SelectItem key={site.id} value={site.id}>
                                                        {site.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        {row.wasteTypeId && !row.disposalSiteId && !sitesQuery.isPending && (
                                            <p className="text-xs text-destructive">Selecciona la celda.</p>
                                        )}
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="size-9 justify-self-end sm:size-8 sm:justify-self-auto"
                                        onClick={() => removeRow(index)}
                                    >
                                        <X />
                                        <span className="sr-only">Quitar</span>
                                    </Button>
                                </div>
                            ))}
                        </div>
                    )}
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-fit"
                        onClick={addRow}
                    >
                        <Plus />
                        Agregar residuo
                    </Button>
                </div>

                <div className="flex items-center gap-2">
                    <Checkbox
                        id="treatment-active"
                        checked={form.active}
                        onCheckedChange={(checked) =>
                            setForm({ ...form, active: checked === true })
                        }
                    />
                    <Label htmlFor="treatment-active" className="font-normal">
                        Activo
                    </Label>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline || rowsIncomplete}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
