import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateTarifaResiduo, TarifaResiduo, TreatmentWithWasteTypes, WasteType } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { AlertCircle, LandPlot } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { useParametersForType } from '../../../../lib/waste-request-catalogs';
import { useTreatmentDisposalSiteResolver } from '../../disposal-sites/lib/disposal-sites';
import { tarifasResiduoQueryKey } from '../../../../lib/tariffs';
import { Button } from '../../../../components/ui/button';
import { WasteTypeSelect } from '../../items/components/WasteTypeSelect';
import { Input } from '../../../../components/ui/input';
import { CurrencyInput } from '../../../../components/CurrencyInput';
import { DatePicker } from '../../../../components/ui/date-picker';
import { Label } from '../../../../components/ui/label';
import { Switch } from '../../../../components/ui/switch';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { treatmentsQueryKey } from '../../../../lib/treatment-query-keys';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { useBusinessTerms } from '../../../../lib/business-terms';

const emptyForm: CreateTarifaResiduo = {
    name: '',
    value: 0,
    annualIncreasePercent: 0,
    status: 'ACTIVA',
    expiresAt: null,
    wasteTypeId: '',
    tratamientoId: '',
    measurementUnitId: '',
};

function toForm(tarifa: TarifaResiduo): CreateTarifaResiduo {
    return {
        name: tarifa.name,
        value: tarifa.value,
        annualIncreasePercent: tarifa.annualIncreasePercent,
        status: tarifa.status === 'VENCIDA' ? 'ACTIVA' : tarifa.status,
        expiresAt: tarifa.expiresAt ? tarifa.expiresAt.slice(0, 10) : null,
        wasteTypeId: tarifa.wasteTypeId,
        tratamientoId: tarifa.tratamientoId ?? '',
        measurementUnitId: tarifa.measurementUnitId,
    };
}

export function TarifaResiduoForm({
    tarifa,
    defaults,
    onDone,
    onSaved,
}: {
    tarifa?: TarifaResiduo;
    defaults?: Partial<Pick<CreateTarifaResiduo, 'wasteTypeId' | 'tratamientoId' | 'measurementUnitId'>>;
    onDone: () => void;
    onSaved?: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateTarifaResiduo>(
        tarifa ? toForm(tarifa) : { ...emptyForm, ...defaults },
    );

    const terms = useBusinessTerms();
    const { wasteEnabled } = terms;
    const units = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const treatments = useQuery({
        queryKey: [...treatmentsQueryKey, 'list', { includeInactive: false, wasteTypeId: '' }],
        queryFn: () => apiClient.get<TreatmentWithWasteTypes[]>('/api/treatments'),
        enabled: wasteEnabled,
    });
    const resolveDisposalSite = useTreatmentDisposalSiteResolver(treatments.data);
    const disposalSite = resolveDisposalSite(form.wasteTypeId, form.tratamientoId);

    const treatmentOptions = useMemo(
        () =>
            form.wasteTypeId
                ? (treatments.data ?? []).filter((treatment) =>
                      treatment.wasteTypes.some((link) => link.wasteTypeId === form.wasteTypeId),
                  )
                : [],
        [treatments.data, form.wasteTypeId],
    );

    function handleWasteTypeChange(wasteTypeId: string, wasteType: WasteType | null) {
        const defaultUnit = wasteType?.defaultMeasurementUnitId;
        setForm({
            ...form,
            wasteTypeId,
            tratamientoId: '',
            measurementUnitId: defaultUnit ?? '',
        });
    }

    const save = useMutation({
        mutationFn: async () => {
            const body = wasteEnabled ? form : { ...form, tratamientoId: null };
            if (tarifa) {
                return apiClient.patch<TarifaResiduo>(`/api/tariffs/items/${tarifa.id}`, body);
            }
            return apiClient.post<TarifaResiduo>('/api/tariffs/items', body);
        },
        onSuccess: async () => {
            toast.success(tarifa ? 'Tarifa actualizada.' : 'Tarifa creada.');
            await queryClient.invalidateQueries({ queryKey: tarifasResiduoQueryKey });
            if (onSaved) {
                onSaved();
                return;
            }
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    const canSubmit =
        !!form.name.trim() &&
        form.value > 0 &&
        !!form.wasteTypeId &&
        (!wasteEnabled || !!form.tratamientoId) &&
        !!form.measurementUnitId;

    return (
        <>
            <DialogHeader className="shrink-0 border-b border-border px-5 py-4 pr-12">
                <DialogTitle>
                    {tarifa ? `Editar tarifa de ${terms.item}` : `Crear tarifa de ${terms.item}`}
                </DialogTitle>
                <DialogDescription>
                    {tarifa
                        ? 'Modifica los datos de la tarifa.'
                        : wasteEnabled
                          ? 'Define el valor por unidad para un residuo y su tratamiento.'
                          : 'Define el valor por unidad para un producto.'}
                </DialogDescription>
            </DialogHeader>
            <form
                onSubmit={handleSubmit}
                className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5"
            >
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar la tarifa.'}
                        </AlertDescription>
                    </Alert>
                )}

                <section className="flex flex-col gap-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Información general
                    </h3>
                    <div className="grid gap-2">
                        <Label htmlFor="tarifa-residuo-name">Nombre</Label>
                        <Input
                            id="tarifa-residuo-name"
                            required
                            placeholder={`Ej. Tarifa de ${terms.item} estándar`}
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                        />
                    </div>
                </section>

                {wasteEnabled && (
                    <section className="flex flex-col gap-3 border-t border-border pt-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Clasificación
                        </h3>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2 sm:col-span-2">
                                <Label htmlFor="tarifa-residuo-waste-type">Tipo de {terms.item}</Label>
                                <WasteTypeSelect
                                    id="tarifa-residuo-waste-type"
                                    value={form.wasteTypeId}
                                    onChange={handleWasteTypeChange}
                                    placeholder={`Selecciona un tipo de ${terms.item}`}
                                    searchPlaceholder={`Buscar tipo de ${terms.item}…`}
                                    showClassification={wasteEnabled}
                                    fallbackLabel={
                                        tarifa?.wasteType && tarifa.wasteTypeId === form.wasteTypeId
                                            ? `${tarifa.wasteType.name} (no disponible)`
                                            : undefined
                                    }
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="tarifa-residuo-treatment">Tratamiento</Label>
                                <Select
                                    value={form.tratamientoId || undefined}
                                    disabled={!form.wasteTypeId}
                                    onValueChange={(value) => setForm({ ...form, tratamientoId: value })}
                                >
                                    <SelectTrigger id="tarifa-residuo-treatment" className="w-full">
                                        <SelectValue
                                            placeholder={
                                                form.wasteTypeId
                                                    ? 'Selecciona un tratamiento'
                                                    : 'Selecciona primero un tipo'
                                            }
                                        />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {treatmentOptions.map((treatment) => (
                                            <SelectItem key={treatment.id} value={treatment.id}>
                                                {treatment.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {form.wasteTypeId && !treatments.isPending && treatmentOptions.length === 0 && (
                                    <p className="text-xs text-muted-foreground">
                                        Este tipo de residuo no tiene tratamientos asociados.
                                    </p>
                                )}
                            </div>
                            <div className="grid gap-2">
                                <Label>Celda de disposición</Label>
                                <div className="flex min-h-9 items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm">
                                    <LandPlot className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                    <span
                                        className={
                                            disposalSite ? 'text-foreground' : 'text-muted-foreground'
                                        }
                                    >
                                        {!form.wasteTypeId
                                            ? 'Selecciona un tipo para ver su celda.'
                                            : !form.tratamientoId
                                              ? 'Selecciona un tratamiento para ver su celda.'
                                              : disposalSite
                                                ? `${disposalSite.name}${disposalSite.active === false ? ' (inactiva)' : ''}`
                                                : 'Sin celda parametrizada.'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </section>
                )}

                <section className="flex flex-col gap-3 border-t border-border pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Condiciones comerciales
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="tarifa-residuo-unit">Unidad de medida</Label>
                            <Select
                                value={form.measurementUnitId || undefined}
                                onValueChange={(value) => setForm({ ...form, measurementUnitId: value })}
                            >
                                <SelectTrigger id="tarifa-residuo-unit" className="w-full">
                                    <SelectValue placeholder="Selecciona una unidad" />
                                </SelectTrigger>
                                <SelectContent>
                                    {units.data?.map((parameter) => (
                                        <SelectItem key={parameter.id} value={parameter.id}>
                                            {parameter.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="tarifa-residuo-value">Valor por unidad</Label>
                            <CurrencyInput
                                id="tarifa-residuo-value"
                                required
                                value={form.value}
                                onValueChange={(value) => setForm({ ...form, value: value ?? 0 })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="tarifa-residuo-increase">Incremento anual (%)</Label>
                            <Input
                                id="tarifa-residuo-increase"
                                type="number"
                                min={0}
                                max={100}
                                step="0.01"
                                placeholder="0"
                                value={form.annualIncreasePercent}
                                onChange={(e) =>
                                    setForm({ ...form, annualIncreasePercent: Number(e.target.value) })
                                }
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="tarifa-residuo-status">Estado</Label>
                            <div className="flex h-9 items-center justify-between gap-3 rounded-lg border border-border px-3">
                                <span className="text-sm text-foreground">
                                    {form.status === 'ACTIVA' ? 'Activa' : 'Inactiva'}
                                </span>
                                <Switch
                                    id="tarifa-residuo-status"
                                    checked={form.status === 'ACTIVA'}
                                    onCheckedChange={(checked) =>
                                        setForm({
                                            ...form,
                                            status: checked ? 'ACTIVA' : 'INACTIVA',
                                        })
                                    }
                                />
                            </div>
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="tarifa-residuo-expires">Fecha de vencimiento</Label>
                            <DatePicker
                                id="tarifa-residuo-expires"
                                value={form.expiresAt}
                                onChange={(value) => setForm({ ...form, expiresAt: value })}
                                placeholder="Sin vencimiento"
                            />
                        </div>
                    </div>
                </section>

                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline || !canSubmit}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
