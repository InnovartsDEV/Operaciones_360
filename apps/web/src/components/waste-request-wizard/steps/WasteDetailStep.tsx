import { lazy, memo, Suspense, useCallback, useMemo } from 'react';
import { COLOMBIA_DEPARTMENTS, getCitiesByDepartment, type SelectableTariff, type WasteTypeCatalog } from '@repo/shared';
import { LandPlot, Loader2, Plus, Trash2, Truck } from 'lucide-react';
import { Input } from '../../ui/input';
import { DatePicker } from '../../ui/date-picker';
import { Label } from '../../ui/label';
import { Textarea } from '../../ui/textarea';
import { Checkbox } from '../../ui/checkbox';
import { Button } from '../../ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../ui/table';
import { cn } from '../../../lib/utils';
import type { StepProps } from '../types';
import type { PickupLocationGuess } from '../PickupLocationMap';
import { WizardSection } from '../WizardSection';
import { resolveItemDisposalSiteId } from '../apply-catalog-defaults';

const PickupLocationMap = lazy(() =>
    import('../PickupLocationMap').then((mod) => ({ default: mod.PickupLocationMap })),
);

function normalize(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .trim();
}

function matchDepartment(guess: string | undefined): string | null {
    if (!guess) return null;
    const norm = normalize(guess);
    return COLOMBIA_DEPARTMENTS.find((d) => normalize(d) === norm) ?? null;
}

function matchCity(department: string | null, guess: string | undefined): string | null {
    if (!department || !guess) return null;
    const norm = normalize(guess);
    return getCitiesByDepartment(department).find((c) => normalize(c) === norm) ?? null;
}

const currencyFormatter = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

const WEEKDAYS: { code: string; label: string }[] = [
    { code: 'Lun', label: 'Lun' },
    { code: 'Mar', label: 'Mar' },
    { code: 'Mié', label: 'Mié' },
    { code: 'Jue', label: 'Jue' },
    { code: 'Vie', label: 'Vie' },
    { code: 'Sáb', label: 'Sáb' },
    { code: 'Dom', label: 'Dom' },
];

export const WasteDetailStep = memo(function WasteDetailStep({
    form,
    setForm,
    catalogs,
    tariffs,
    catalogsByWasteType,
    isCatalogLoading,
    showPricing = true,
}: StepProps & {
    tariffs: SelectableTariff[];
    catalogsByWasteType: Record<string, WasteTypeCatalog>;
    isCatalogLoading: boolean;
    showPricing?: boolean;
}) {
    const pickupCities = useMemo(
        () => getCitiesByDepartment(form.pickupDepartment),
        [form.pickupDepartment],
    );

    const handlePickupLocationChange = useCallback(
        ({ lat, lng }: { lat: number; lng: number }) =>
            setForm((prev) => ({ ...prev, pickupLat: lat, pickupLng: lng })),
        [setForm],
    );

    const handlePickupAddressGuess = useCallback(
        (guess: PickupLocationGuess) => {
            const department = matchDepartment(guess.department);
            const city = department ? matchCity(department, guess.city) : null;
            setForm((prev) => ({
                ...prev,
                pickupDepartment: department ?? prev.pickupDepartment,
                pickupCity: city ?? prev.pickupCity,
                pickupAddress: guess.address ?? prev.pickupAddress,
            }));
        },
        [setForm],
    );

    const vehicleCapacity = (id: string | null | undefined) => {
        if (!id) return null;
        const vehicleTypeParam = catalogs.vehicleType.find((p) => p.id === id);
        const raw = vehicleTypeParam?.attributes?.capacidad_maxima;
        if (typeof raw !== 'number') return null;
        const unitId = vehicleTypeParam?.attributes?.capacidadMaximaUnidadId;
        const unit =
            typeof unitId === 'string' && unitId
                ? catalogs.measurementUnit.find((u) => u.id === unitId)?.name ?? null
                : null;
        return { value: raw, unit };
    };

    const isMeasurementUnitLocked = (wasteTypeId: string) =>
        catalogs.wasteType.find((p) => p.id === wasteTypeId)?.attributes?.lockMeasurementUnit === true;

    const setItem = (index: number, patch: Record<string, unknown>) =>
        setForm((prev) => ({
            ...prev,
            items: prev.items.map((item, i) =>
                i === index ? { ...item, ...patch } : item,
            ),
        }));

    const addItem = () =>
        setForm((prev) => ({
            ...prev,
            items: [
                ...prev.items,
                {
                    wasteTypeId: '',
                    approximateQuantity: 0,
                    measurementUnitId: '',
                    tariffId: null,
                    treatmentId: null,
                    disposalSiteId: null,
                    manualTrips: null,
                },
            ],
        }));

    const removeItem = (index: number) =>
        setForm((prev) => ({
            ...prev,
            items: prev.items.filter((_, i) => i !== index),
        }));

    const toggleWeekday = (code: string) =>
        setForm((prev) => ({
            ...prev,
            pickupWeekdays: prev.pickupWeekdays.includes(code)
                ? prev.pickupWeekdays.filter((w) => w !== code)
                : [...prev.pickupWeekdays, code],
        }));

    const offeredTariffs = (
        catalog: WasteTypeCatalog | null,
        wasteTypeId: string,
        treatmentId: string | null | undefined,
    ) =>
        (catalog?.tariffs ?? tariffs.filter((t) => t.wasteTypeId === wasteTypeId)).filter(
            (t) => !treatmentId || t.tratamientoId === treatmentId,
        );

    const resolveItemTariff = (item: (typeof form.items)[number]) => {
        if (!item.tariffId) return null;
        const catalog = item.wasteTypeId ? catalogsByWasteType[item.wasteTypeId] ?? null : null;
        return offeredTariffs(catalog, item.wasteTypeId, item.treatmentId).find(
            (t) => t.id === item.tariffId,
        ) ?? null;
    };

    const totalQuantity = form.items.reduce((sum, item) => sum + (item.approximateQuantity || 0), 0);
    const vehicleCapacityInfo = vehicleCapacity(form.vehicleTypeId);
    const capacity = vehicleCapacityInfo?.value ?? null;
    const autoTrips = form.requiresTransport && capacity ? Math.ceil(totalQuantity / capacity) : null;
    const trips = form.manualTrips ?? autoTrips;
    const ratesSum = form.items.reduce((sum, item) => sum + (resolveItemTariff(item)?.value ?? 0), 0);

    return (
        <div className="flex min-w-0 flex-col gap-6">
            <WizardSection title="Residuos a recolectar">
                <div className="overflow-x-auto rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="min-w-32.5">Tipo de residuo</TableHead>
                                <TableHead className="min-w-40">Cantidad</TableHead>
                                <TableHead className="min-w-32.5">Tratamiento</TableHead>
                                {showPricing && <TableHead className="min-w-37.5">Tarifa</TableHead>}
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {form.items.map((item, index) => {
                                const catalog = item.wasteTypeId
                                    ? catalogsByWasteType[item.wasteTypeId] ?? null
                                    : null;
                                const treatmentTariffs = offeredTariffs(catalog, item.wasteTypeId, item.treatmentId);
                                return (
                                    <TableRow key={index}>
                                        <TableCell className="align-top">
                                            <Select
                                                value={item.wasteTypeId || undefined}
                                                onValueChange={(value) => {
                                                    const defaultUnit = catalogs.wasteType.find(
                                                        (p) => p.id === value,
                                                    )?.attributes?.defaultMeasurementUnitId;
                                                    setItem(index, {
                                                        wasteTypeId: value,
                                                        treatmentId: null,
                                                        tariffId: null,
                                                        disposalSiteId: null,
                                                        ...(typeof defaultUnit === 'string' && defaultUnit
                                                            ? { measurementUnitId: defaultUnit }
                                                            : {}),
                                                    });
                                                }}
                                            >
                                                <SelectTrigger id={`wrw-waste-type-${index}`} className="w-full">
                                                    <SelectValue placeholder="Selecciona" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {catalogs.wasteType.map((p) => (
                                                        <SelectItem key={p.id} value={p.id}>
                                                            {p.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </TableCell>
                                        <TableCell className="align-top">
                                            <div className="flex gap-1.5">
                                                <Input
                                                    id={`wrw-quantity-${index}`}
                                                    type="number"
                                                    step="0.01"
                                                    min={0}
                                                    required
                                                    value={item.approximateQuantity || ''}
                                                    onChange={(e) =>
                                                        setItem(index, {
                                                            approximateQuantity: Number(e.target.value),
                                                        })
                                                    }
                                                    className="w-16"
                                                    placeholder="0"
                                                />
                                                <Select
                                                    value={item.measurementUnitId || undefined}
                                                    onValueChange={(value) =>
                                                        setItem(index, { measurementUnitId: value })
                                                    }
                                                    disabled={isMeasurementUnitLocked(item.wasteTypeId)}
                                                >
                                                    <SelectTrigger
                                                        id={`wrw-measurement-unit-${index}`}
                                                        aria-label="Unidad de medida"
                                                        className="w-20 shrink-0"
                                                    >
                                                        <SelectValue placeholder="Unidad" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {catalogs.measurementUnit.map((p) => (
                                                            <SelectItem key={p.id} value={p.id}>
                                                                {p.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </TableCell>
                                        <TableCell className="align-top">
                                            {item.wasteTypeId && isCatalogLoading ? (
                                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                                    <Loader2 className="size-3 animate-spin" />
                                                    Cargando…
                                                </div>
                                            ) : item.wasteTypeId &&
                                              catalog &&
                                              catalog.treatments.length === 0 &&
                                              !item.treatmentId ? (
                                                <p className="text-xs text-muted-foreground">
                                                    Sin tratamientos — un asesor te contactará.
                                                </p>
                                            ) : (
                                                <Select
                                                    value={item.treatmentId ?? '__none__'}
                                                    onValueChange={(value) =>
                                                        {
                                                            const treatmentId = value === '__none__' ? null : value;
                                                            setItem(index, {
                                                                treatmentId,
                                                                tariffId: null,
                                                                disposalSiteId: resolveItemDisposalSiteId(
                                                                    catalog,
                                                                    treatmentId,
                                                                ),
                                                            });
                                                        }
                                                    }
                                                    disabled={!item.wasteTypeId || isCatalogLoading}
                                                >
                                                    <SelectTrigger id={`wrw-treatment-${index}`} className="w-full">
                                                        <SelectValue placeholder="Selecciona" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="__none__">Sin especificar</SelectItem>
                                                        {item.treatmentId &&
                                                            catalog &&
                                                            !catalog.treatments.some(
                                                                (t) => t.id === item.treatmentId,
                                                            ) && (
                                                                <SelectItem value={item.treatmentId}>
                                                                    {item.treatment?.name
                                                                        ? `${item.treatment.name} (inactivo)`
                                                                        : 'Tratamiento anterior (inactivo)'}
                                                                </SelectItem>
                                                            )}
                                                        {catalog?.treatments.map((t) => (
                                                            <SelectItem key={t.id} value={t.id}>
                                                                {t.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            )}
                                            {item.treatmentId && catalog && (
                                                <div className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                                                    <LandPlot className="size-3 shrink-0" />
                                                    <span className="truncate">
                                                        {catalog.treatments.find((t) => t.id === item.treatmentId)
                                                            ?.disposalSite?.name ?? 'Sin celda configurada'}
                                                    </span>
                                                </div>
                                            )}
                                        </TableCell>
                                        {showPricing && (
                                            <TableCell className="align-top">
                                                {!item.wasteTypeId ? (
                                                    <p className="text-xs text-muted-foreground">Selecciona un residuo</p>
                                                ) : treatmentTariffs.length === 0 ? (
                                                    <p className="text-xs text-muted-foreground">
                                                        Sin tarifas — un asesor te contactará.
                                                    </p>
                                                ) : (
                                                    <Select
                                                        value={item.tariffId ?? undefined}
                                                        onValueChange={(value) => setItem(index, { tariffId: value })}
                                                    >
                                                        <SelectTrigger id={`wrw-tariff-${index}`} className="w-full">
                                                            <SelectValue placeholder="Selecciona" />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {treatmentTariffs.map((tariff) => (
                                                                <SelectItem key={tariff.id} value={tariff.id}>
                                                                    {tariff.name} — {currencyFormatter.format(tariff.value)}
                                                                    {tariff.isNegotiated ? ' · Negociada' : ''}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                )}
                                            </TableCell>
                                        )}
                                        <TableCell className="text-right align-top">
                                            {form.items.length > 1 && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    className="text-destructive hover:text-destructive"
                                                    onClick={() => removeItem(index)}
                                                >
                                                    <Trash2 className="size-4" />
                                                    <span className="sr-only">Quitar</span>
                                                </Button>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </div>

                <div>
                    <Button type="button" variant="outline" onClick={addItem}>
                        <Plus className="size-4" />
                        Agregar otro residuo
                    </Button>
                </div>

                {showPricing && (
                    <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span className="text-muted-foreground">Cantidad total</span>
                            <span className="font-medium text-foreground">{Number(totalQuantity.toFixed(2))}</span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span className="text-muted-foreground">Suma de tarifas</span>
                            <span className="font-medium text-foreground">{currencyFormatter.format(ratesSum)}</span>
                        </div>
                        <div className="flex items-end gap-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="wrw-trips">Viajes</Label>
                                <Input
                                    id="wrw-trips"
                                    type="number"
                                    min={1}
                                    step={1}
                                    className="w-24"
                                    value={trips ?? ''}
                                    onChange={(e) => {
                                        const raw = e.target.value;
                                        setForm({
                                            ...form,
                                            manualTrips: raw === '' ? null : Math.max(1, Math.round(Number(raw))),
                                        });
                                    }}
                                />
                            </div>
                            {form.manualTrips != null && (
                                <button
                                    type="button"
                                    className="text-xs text-primary underline-offset-2 hover:underline"
                                    onClick={() => setForm({ ...form, manualTrips: null })}
                                >
                                    Usar automático
                                    {autoTrips ? ` (${autoTrips})` : ''}
                                </button>
                            )}
                        </div>
                        {trips != null && ratesSum > 0 ? (
                            <p className="text-sm text-muted-foreground">
                                {trips} viaje{trips === 1 ? '' : 's'} × {currencyFormatter.format(ratesSum)} ={' '}
                                <span className="font-semibold text-foreground">
                                    {currencyFormatter.format(trips * ratesSum)}
                                </span>
                            </p>
                        ) : (
                            <p className="text-xs text-muted-foreground">
                                {form.requiresTransport
                                    ? 'Selecciona un tipo de vehículo con capacidad configurada, o ingresa los viajes manualmente.'
                                    : 'Ingresa los viajes manualmente para calcular el total, o un asesor te contactará con la cotización.'}
                            </p>
                        )}
                    </div>
                )}
            </WizardSection>

            <WizardSection title="Transporte y recolección">
                <label
                    htmlFor="wrw-requires-transport"
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
                >
                    <Checkbox
                        id="wrw-requires-transport"
                        checked={form.requiresTransport}
                        onCheckedChange={(checked) =>
                            setForm({
                                ...form,
                                requiresTransport: checked === true,
                                pickupAddress: checked === true ? form.pickupAddress : null,
                                pickupDepartment: checked === true ? form.pickupDepartment : null,
                                pickupCity: checked === true ? form.pickupCity : null,
                                pickupLat: checked === true ? form.pickupLat : null,
                                pickupLng: checked === true ? form.pickupLng : null,
                                pickupFrequencyId: checked === true ? form.pickupFrequencyId : null,
                                pickupStartDate: checked === true ? form.pickupStartDate : null,
                                pickupWeekdays: checked === true ? form.pickupWeekdays : [],
                            })
                        }
                    />
                    <div className="flex flex-col gap-0.5">
                        <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                            <Truck className="size-4 text-muted-foreground" />
                            Requiere que RCH transporte el residuo
                        </span>
                        <span className="text-xs text-muted-foreground">
                            Marca si necesitas servicio de recolección a domicilio.
                        </span>
                    </div>
                </label>
                {form.requiresTransport && (
                    <div className="grid items-start gap-4 sm:grid-cols-2">
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="wrw-vehicle-type">Tipo de vehículo</Label>
                            <Select
                                value={form.vehicleTypeId ?? undefined}
                                onValueChange={(value) => setForm({ ...form, vehicleTypeId: value })}
                            >
                                <SelectTrigger id="wrw-vehicle-type" className="w-full">
                                    <SelectValue placeholder="Selecciona" />
                                </SelectTrigger>
                                <SelectContent>
                                    {catalogs.vehicleType.map((p) => (
                                        <SelectItem key={p.id} value={p.id}>
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {capacity != null && (
                                <p className="text-xs text-muted-foreground">
                                    Capacidad: {capacity}
                                    {vehicleCapacityInfo?.unit ? ` ${vehicleCapacityInfo.unit}` : ''}
                                </p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="wrw-pickup-department">Departamento</Label>
                            <Select
                                value={form.pickupDepartment ?? undefined}
                                onValueChange={(value) =>
                                    setForm({ ...form, pickupDepartment: value, pickupCity: null })
                                }
                            >
                                <SelectTrigger id="wrw-pickup-department" className="w-full">
                                    <SelectValue placeholder="Selecciona" />
                                </SelectTrigger>
                                <SelectContent position="popper" sideOffset={4}>
                                    {COLOMBIA_DEPARTMENTS.map((department) => (
                                        <SelectItem key={department} value={department}>
                                            {department}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="wrw-pickup-city">Ciudad / Municipio</Label>
                            <Select
                                value={form.pickupCity ?? undefined}
                                onValueChange={(value) => setForm({ ...form, pickupCity: value })}
                                disabled={!form.pickupDepartment}
                            >
                                <SelectTrigger id="wrw-pickup-city" className="w-full">
                                    <SelectValue placeholder="Selecciona un departamento primero" />
                                </SelectTrigger>
                                <SelectContent position="popper" sideOffset={4}>
                                    {pickupCities.map((city) => (
                                        <SelectItem key={city} value={city}>
                                            {city}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="wrw-pickup-address">Dirección (calle, carrera, número)</Label>
                            <Input
                                id="wrw-pickup-address"
                                required
                                placeholder="Ej. Calle 12 #34-56"
                                value={form.pickupAddress ?? ''}
                                onChange={(e) =>
                                    setForm({ ...form, pickupAddress: e.target.value || null })
                                }
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label>Ubicación en el mapa</Label>
                            <Suspense
                                fallback={
                                    <div className="flex h-64 items-center justify-center rounded-lg border border-border text-sm text-muted-foreground">
                                        <Loader2 className="mr-2 size-4 animate-spin" />
                                        Cargando mapa…
                                    </div>
                                }
                            >
                                <PickupLocationMap
                                    lat={form.pickupLat ?? null}
                                    lng={form.pickupLng ?? null}
                                    onChange={handlePickupLocationChange}
                                    onAddressGuess={handlePickupAddressGuess}
                                />
                            </Suspense>
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="wrw-pickup-start-date">Fecha de inicio de recolección</Label>
                            <DatePicker
                                id="wrw-pickup-start-date"
                                value={form.pickupStartDate}
                                onChange={(value) => setForm({ ...form, pickupStartDate: value })}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label>Días de la semana</Label>
                            <div className="flex flex-wrap gap-1.5">
                                {WEEKDAYS.map((day) => {
                                    const active = form.pickupWeekdays.includes(day.code);
                                    return (
                                        <label
                                            key={day.code}
                                            htmlFor={`wrw-weekday-${day.code}`}
                                            className={cn(
                                                'flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-sm transition-colors',
                                                active
                                                    ? 'border-primary bg-primary/5 text-foreground'
                                                    : 'border-border text-muted-foreground hover:bg-muted/40',
                                            )}
                                        >
                                            <Checkbox
                                                id={`wrw-weekday-${day.code}`}
                                                checked={active}
                                                onCheckedChange={() => toggleWeekday(day.code)}
                                            />
                                            {day.label}
                                        </label>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="wrw-pickup-frequency">Frecuencia de recolección</Label>
                            <Select
                                value={form.pickupFrequencyId ?? undefined}
                                onValueChange={(value) =>
                                    setForm({ ...form, pickupFrequencyId: value })
                                }
                            >
                                <SelectTrigger id="wrw-pickup-frequency" className="w-full">
                                    <SelectValue placeholder="Selecciona" />
                                </SelectTrigger>
                                <SelectContent>
                                    {catalogs.pickupFrequency.map((p) => (
                                        <SelectItem key={p.id} value={p.id}>
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                )}

                <div className="grid gap-2">
                    <Label htmlFor="wrw-observations">Observaciones</Label>
                    <Textarea
                        id="wrw-observations"
                        maxLength={1000}
                        value={form.observations ?? ''}
                        onChange={(e) => setForm({ ...form, observations: e.target.value || null })}
                        placeholder="Información adicional para la cotización (opcional)"
                        className="min-h-20"
                    />
                </div>
            </WizardSection>
        </div>
    );
});
