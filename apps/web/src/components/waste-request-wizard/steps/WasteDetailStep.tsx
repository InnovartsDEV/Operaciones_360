import { lazy, memo, Suspense, useCallback, useMemo } from 'react';
import { COLOMBIA_DEPARTMENTS, getCitiesByDepartment, type SelectableTariff, type WasteTypeCatalog } from '@repo/shared';
import { CheckCircle2, LandPlot, Loader2, Plus, Trash2, Truck } from 'lucide-react';
import { Input } from '../../ui/input';
import { DatePicker } from '../../ui/date-picker';
import { Label } from '../../ui/label';
import { Textarea } from '../../ui/textarea';
import { Checkbox } from '../../ui/checkbox';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { cn } from '../../../lib/utils';
import type { StepProps } from '../types';
import type { PickupLocationGuess } from '../PickupLocationMap';
import { WizardSection } from '../WizardSection';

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

    const vehicleTypeName = (id: string | null) =>
        id ? (catalogs.vehicleType.find((p) => p.id === id)?.name ?? id) : null;

    const vehicleCapacity = (id: string | null) => {
        if (!id) return null;
        const raw = catalogs.vehicleType.find((p) => p.id === id)?.attributes?.capacidad_maxima;
        return typeof raw === 'number' ? raw : null;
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

    return (
        <div className="flex flex-col gap-6">
            <WizardSection title="Residuos a recolectar">
                <div className="flex flex-col gap-4">
                    {form.items.map((item, index) => {
                        const catalog = item.wasteTypeId
                            ? catalogsByWasteType[item.wasteTypeId] ?? null
                            : null;
                        const treatmentTariffs = offeredTariffs(catalog, item.wasteTypeId, item.treatmentId);
                        return (
                            <div
                                key={index}
                                className="flex flex-col gap-4 rounded-lg border border-border p-4"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-semibold text-foreground">
                                        Residuo {index + 1}
                                    </span>
                                    {form.items.length > 1 && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="text-destructive hover:text-destructive"
                                            onClick={() => removeItem(index)}
                                        >
                                            <Trash2 className="size-4" />
                                            Quitar
                                        </Button>
                                    )}
                                </div>

                                <div className="grid items-start gap-4 sm:grid-cols-2">
                                    <div className="grid gap-2 sm:col-span-2">
                                        <Label htmlFor={`wrw-waste-type-${index}`}>Tipo de residuo</Label>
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
                                    </div>
                                    <div className="grid gap-2 sm:col-span-2">
                                        <Label htmlFor={`wrw-quantity-${index}`}>Cantidad aproximada</Label>
                                        <div className="flex gap-2">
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
                                                className="flex-1"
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
                                                    className="w-40 shrink-0"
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
                                    </div>
                                </div>

                                {item.wasteTypeId && isCatalogLoading && (
                                    <div className="flex items-center gap-2 rounded-lg border border-border p-4 text-sm text-muted-foreground">
                                        <Loader2 className="size-4 animate-spin" />
                                        Cargando opciones para este tipo de residuo…
                                    </div>
                                )}

                                <div className="grid gap-4">
                                    <div className="grid gap-2">
                                        <Label htmlFor={`wrw-treatment-${index}`}>Tratamiento</Label>
                                        {item.wasteTypeId &&
                                        catalog &&
                                        catalog.treatments.length === 0 ? (
                                            <p className="text-sm text-muted-foreground">
                                                No hay tratamientos configurados para este tipo de residuo. Un asesor te
                                                contactará con la cotización correspondiente.
                                            </p>
                                        ) : (
                                            <Select
                                                value={item.treatmentId ?? '__none__'}
                                                onValueChange={(value) =>
                                                    setItem(index, {
                                                        treatmentId: value === '__none__' ? null : value,
                                                        tariffId: null,
                                                    })
                                                }
                                                disabled={!item.wasteTypeId || isCatalogLoading}
                                            >
                                                <SelectTrigger id={`wrw-treatment-${index}`} className="w-full">
                                                    <SelectValue placeholder="Selecciona un tratamiento" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="__none__">Sin especificar</SelectItem>
                                                    {catalog?.treatments.map((t) => (
                                                        <SelectItem key={t.id} value={t.id}>
                                                            {t.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    </div>

                                    {item.disposalSiteId && catalog?.disposalSite && (
                                        <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm">
                                            <LandPlot className="size-4 text-primary" />
                                            <span className="text-muted-foreground">Disposición en</span>
                                            <span className="font-medium text-foreground">
                                                {catalog.disposalSite.name}
                                            </span>
                                            <span className="font-mono text-xs text-muted-foreground">
                                                ({catalog.disposalSite.code})
                                            </span>
                                        </div>
                                    )}

                                    {showPricing && (
                                        <div className="grid gap-2">
                                            <Label>Tarifa del servicio</Label>
                                            {!item.wasteTypeId ? (
                                                <p className="text-sm text-muted-foreground">
                                                    Selecciona un tipo de residuo para ver las tarifas disponibles.
                                                </p>
                                            ) : treatmentTariffs.length === 0 ? (
                                                <p className="text-sm text-muted-foreground">
                                                    Aún no hay tarifas configuradas para tu perfil. Un asesor te contactará con la
                                                    cotización correspondiente.
                                                </p>
                                            ) : (
                                                <div className="flex flex-col gap-2">
                                                    {treatmentTariffs.map((tariff) => {
                                                        const selected = item.tariffId === tariff.id;
                                                        const vehicleName = vehicleTypeName(tariff.vehicleTypeId);
                                                        return (
                                                            <button
                                                                key={tariff.id}
                                                                type="button"
                                                                onClick={() => setItem(index, { tariffId: tariff.id })}
                                                                className={cn(
                                                                    'flex items-center justify-between gap-3 rounded-lg border p-4 text-left transition-all',
                                                                    selected
                                                                        ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                                                                        : 'border-border hover:bg-muted',
                                                                )}
                                                            >
                                                                <div className="flex flex-col gap-1">
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="text-sm font-medium text-foreground">
                                                                            {tariff.name}
                                                                        </span>
                                                                        {tariff.isNegotiated && (
                                                                            <Badge variant="secondary">Tarifa negociada</Badge>
                                                                        )}
                                                                    </div>
                                                                    {vehicleName && (
                                                                        <span className="text-xs text-muted-foreground">
                                                                            Vehículo: {vehicleName}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-sm font-semibold text-foreground">
                                                                        {currencyFormatter.format(tariff.value)}
                                                                    </span>
                                                                    {selected && <CheckCircle2 className="size-4 text-primary" />}
                                                                </div>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            {item.tariffId &&
                                                (() => {
                                                    const selectedTariff = treatmentTariffs.find(
                                                        (t) => t.id === item.tariffId,
                                                    );
                                                    if (!selectedTariff) return null;
                                                    const capacity = vehicleCapacity(selectedTariff.vehicleTypeId);
                                                    const autoTrips = capacity
                                                        ? Math.ceil((item.approximateQuantity || 0) / capacity)
                                                        : null;
                                                    const trips = item.manualTrips ?? autoTrips;
                                                    return (
                                                        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
                                                            <div className="flex items-end gap-3">
                                                                <div className="grid gap-1.5">
                                                                    <Label htmlFor={`wrw-trips-${index}`}>Viajes</Label>
                                                                    <Input
                                                                        id={`wrw-trips-${index}`}
                                                                        type="number"
                                                                        min={1}
                                                                        step={1}
                                                                        className="w-24"
                                                                        value={trips ?? ''}
                                                                        onChange={(e) => {
                                                                            const raw = e.target.value;
                                                                            setItem(index, {
                                                                                manualTrips:
                                                                                    raw === ''
                                                                                        ? null
                                                                                        : Math.max(
                                                                                              1,
                                                                                              Math.round(Number(raw)),
                                                                                          ),
                                                                            });
                                                                        }}
                                                                    />
                                                                </div>
                                                                {item.manualTrips != null && (
                                                                    <button
                                                                        type="button"
                                                                        className="text-xs text-primary underline-offset-2 hover:underline"
                                                                        onClick={() =>
                                                                            setItem(index, { manualTrips: null })
                                                                        }
                                                                    >
                                                                        Usar automático
                                                                        {autoTrips ? ` (${autoTrips})` : ''}
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {trips != null ? (
                                                                <p className="text-xs text-muted-foreground">
                                                                    {trips} viaje{trips === 1 ? '' : 's'} ×{' '}
                                                                    {currencyFormatter.format(selectedTariff.value)} ={' '}
                                                                    <span className="font-medium text-foreground">
                                                                        {currencyFormatter.format(
                                                                            trips * selectedTariff.value,
                                                                        )}
                                                                    </span>
                                                                </p>
                                                            ) : (
                                                                <p className="text-xs text-muted-foreground">
                                                                    El tipo de vehículo de esta tarifa no tiene capacidad
                                                                    máxima configurada — ingresa los viajes manualmente.
                                                                </p>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div>
                    <Button type="button" variant="outline" onClick={addItem}>
                        <Plus className="size-4" />
                        Agregar otro residuo
                    </Button>
                </div>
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
