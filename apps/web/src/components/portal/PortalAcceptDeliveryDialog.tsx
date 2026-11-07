import { newUuid } from "@/lib/uuid";
import { useState } from 'react';
import {
    CLIENT_DELIVERY_MAX_VEHICLES,
    clientDeliveryPlanSchema,
    type ClientDeliveryPlan,
    type WasteRequest,
} from '@repo/shared';
import { Plus, Trash2 } from 'lucide-react';
import { todayInBogota } from '../../lib/date-only';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { DatePicker } from '../ui/date-picker';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '../ui/dialog';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { TimePicker } from '../ui/time-picker';
import { ClientDriverForm } from '../client-fleet/ClientDriverForm';
import { useClientFleetDrivers } from '../client-fleet/client-fleet-api';

type DeliveryRow = {
    key: string;
    date: string | null;
    time: string | null;
    vehicleId: string;
    driverId: string;
    wasteTypeIds: string[];
};

function requestWastes(wasteRequest: WasteRequest) {
    const seen = new Set<string>();
    return wasteRequest.items.flatMap((item) => {
        if (seen.has(item.wasteTypeId)) return [];
        seen.add(item.wasteTypeId);
        return [{ id: item.wasteTypeId, name: item.wasteType?.name ?? 'Residuo' }];
    });
}

function initialRows(wasteRequest: WasteRequest, vehicleIds: string[], allWasteTypeIds: string[]): DeliveryRow[] {
    const previous = wasteRequest.deliveryProposal?.trips ?? [];
    if (previous.length > 0) {
        return previous.map((trip) => ({
            key: trip.id,
            date: trip.date ? trip.date.slice(0, 10) : null,
            time: trip.time,
            vehicleId: vehicleIds.includes(trip.vehicleId) ? trip.vehicleId : '',
            driverId: trip.driverId ?? '',
            wasteTypeIds: trip.wastes
                .map((waste) => waste.wasteTypeId)
                .filter((id) => allWasteTypeIds.includes(id)),
        }));
    }
    const principal = wasteRequest.deliveryVehicles?.find((vehicle) => vehicle.isPrincipal && vehicle.isActive);
    return [
        {
            key: newUuid(),
            date: wasteRequest.deliveryDate ? wasteRequest.deliveryDate.slice(0, 10) : null,
            time: null,
            vehicleId: principal?.id ?? vehicleIds[0] ?? '',
            driverId: '',
            wasteTypeIds: allWasteTypeIds,
        },
    ];
}

export function PortalAcceptDeliveryDialog({
    open,
    onOpenChange,
    wasteRequest,
    submitting,
    onConfirm,
    mode = 'accept',
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    wasteRequest: WasteRequest;
    submitting: boolean;
    onConfirm: (delivery: ClientDeliveryPlan) => void;
    mode?: 'accept' | 'propose';
}) {
    const basePath = `/api/client-portal/organizations/${wasteRequest.organizationId}/fleet`;
    const drivers = useClientFleetDrivers(basePath, open);
    const vehicles = (wasteRequest.deliveryVehicles ?? []).filter((vehicle) => vehicle.isActive);
    const wastes = requestWastes(wasteRequest);
    const allWasteTypeIds = wastes.map((waste) => waste.id);

    const [rows, setRows] = useState<DeliveryRow[]>(() =>
        initialRows(
            wasteRequest,
            vehicles.map((vehicle) => vehicle.id),
            allWasteTypeIds,
        ),
    );
    const [creatingDriverFor, setCreatingDriverFor] = useState<string | null>(null);

    const activeDrivers = (drivers.data ?? []).filter((driver) => driver.isActive);
    const minDate = todayInBogota();
    const contractStart = wasteRequest.contractStartDate?.slice(0, 10);
    const effectiveMin = contractStart && contractStart > minDate ? contractStart : minDate;
    const contractEnd = wasteRequest.contractEndDate?.slice(0, 10);

    const dateErrorOf = (date: string | null) =>
        date && date < minDate
            ? 'La fecha no puede ser anterior a hoy.'
            : date && ((contractEnd && date > contractEnd) || (contractStart && date < contractStart))
              ? 'La fecha debe estar dentro de la vigencia del contrato.'
              : null;

    const plan: ClientDeliveryPlan = {
        vehicles: rows.map((row) => ({
            date: row.date ?? '',
            time: row.time ?? '',
            vehicleId: row.vehicleId,
            driverId: row.driverId,
            wastes: row.wasteTypeIds.map((wasteTypeId) => ({ wasteTypeId })),
        })),
    };
    const parsed = clientDeliveryPlanSchema.safeParse(plan);
    const duplicateErrors = new Map<number, string>();
    if (!parsed.success) {
        for (const issue of parsed.error.issues) {
            if (issue.code === 'custom' && typeof issue.path[1] === 'number') {
                duplicateErrors.set(issue.path[1], issue.message);
            }
        }
    }
    const complete = parsed.success && rows.every((row) => !dateErrorOf(row.date));

    const updateRow = (key: string, patch: Partial<DeliveryRow>) =>
        setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    const toggleWaste = (row: DeliveryRow, wasteTypeId: string) =>
        updateRow(row.key, {
            wasteTypeIds: row.wasteTypeIds.includes(wasteTypeId)
                ? row.wasteTypeIds.filter((id) => id !== wasteTypeId)
                : [...row.wasteTypeIds, wasteTypeId],
        });
    const addRow = () =>
        setRows((current) => [
            ...current,
            {
                key: newUuid(),
                date: current[current.length - 1]?.date ?? null,
                time: null,
                vehicleId: '',
                driverId: '',
                wasteTypeIds: allWasteTypeIds,
            },
        ]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                {creatingDriverFor ? (
                    <ClientDriverForm
                        basePath={basePath}
                        onDone={(saved) => {
                            if (saved) updateRow(creatingDriverFor, { driverId: saved.id });
                            setCreatingDriverFor(null);
                        }}
                    />
                ) : (
                    <>
                        <DialogHeader>
                            <DialogTitle>
                                {mode === 'accept' ? 'Aceptar cotización y solicitar entrega' : 'Solicitar entrega'}
                            </DialogTitle>
                            <DialogDescription>
                                Indica cada vehículo que llevará residuos a planta: cuándo, con qué conductor y qué
                                residuos lleva. Bioger revisará y confirmará tu entrega.
                                {mode === 'accept' && ' Una vez aceptada no podrás cambiar tu respuesta.'}
                            </DialogDescription>
                        </DialogHeader>
                        {vehicles.length === 0 && (
                            <p className="text-xs text-destructive">
                                Ninguno de los vehículos elegidos sigue activo. Comunícate con tu asesor.
                            </p>
                        )}
                        <div className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto pr-1">
                            {rows.map((row, index) => {
                                const prefix = `delivery-${row.key}`;
                                const dateError = dateErrorOf(row.date);
                                const rowError = duplicateErrors.get(index);
                                return (
                                    <fieldset
                                        key={row.key}
                                        className={cn(
                                            'grid gap-3 rounded-md border border-border p-3',
                                            (dateError || rowError) && 'border-destructive/60',
                                        )}
                                    >
                                        <legend className="flex w-full items-center justify-between gap-2 px-1 text-sm font-medium">
                                            <span>Vehículo {index + 1}</span>
                                            {rows.length > 1 && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="size-7"
                                                    aria-label={`Quitar vehículo ${index + 1}`}
                                                    onClick={() =>
                                                        setRows((current) => current.filter((item) => item.key !== row.key))
                                                    }
                                                >
                                                    <Trash2 className="size-4" />
                                                </Button>
                                            )}
                                        </legend>
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <div className="grid gap-1.5">
                                                <Label htmlFor={`${prefix}-date`}>Fecha de entrega</Label>
                                                <DatePicker
                                                    id={`${prefix}-date`}
                                                    value={row.date}
                                                    onChange={(date) => updateRow(row.key, { date })}
                                                    minDate={effectiveMin}
                                                    aria-invalid={!!dateError}
                                                />
                                                {dateError && <p className="text-xs text-destructive">{dateError}</p>}
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label htmlFor={`${prefix}-time`}>Hora de entrega</Label>
                                                <TimePicker
                                                    id={`${prefix}-time`}
                                                    value={row.time}
                                                    onChange={(time) => updateRow(row.key, { time })}
                                                />
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label htmlFor={`${prefix}-vehicle`}>Vehículo</Label>
                                                <Select
                                                    value={row.vehicleId || undefined}
                                                    onValueChange={(vehicleId) => updateRow(row.key, { vehicleId })}
                                                >
                                                    <SelectTrigger id={`${prefix}-vehicle`} className="w-full">
                                                        <SelectValue placeholder="Selecciona el vehículo" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {vehicles.map((vehicle) => (
                                                            <SelectItem key={vehicle.id} value={vehicle.id}>
                                                                {vehicle.plate}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="grid gap-1.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <Label htmlFor={`${prefix}-driver`}>Conductor</Label>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-6 px-2 text-xs"
                                                        onClick={() => setCreatingDriverFor(row.key)}
                                                    >
                                                        <Plus className="size-3" />
                                                        Nuevo
                                                    </Button>
                                                </div>
                                                <Select
                                                    value={row.driverId || undefined}
                                                    onValueChange={(driverId) => updateRow(row.key, { driverId })}
                                                >
                                                    <SelectTrigger id={`${prefix}-driver`} className="w-full">
                                                        <SelectValue placeholder="Selecciona el conductor" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {activeDrivers.map((driver) => (
                                                            <SelectItem key={driver.id} value={driver.id}>
                                                                {driver.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                        <div className="grid gap-1.5">
                                            <span className="text-sm font-medium">Residuos que lleva</span>
                                            <div className="flex flex-wrap gap-x-4 gap-y-2">
                                                {wastes.map((waste) => (
                                                    <label
                                                        key={waste.id}
                                                        className="flex items-center gap-2 text-sm"
                                                    >
                                                        <Checkbox
                                                            checked={row.wasteTypeIds.includes(waste.id)}
                                                            onCheckedChange={() => toggleWaste(row, waste.id)}
                                                        />
                                                        {waste.name}
                                                    </label>
                                                ))}
                                            </div>
                                            {row.wasteTypeIds.length === 0 && (
                                                <p className="text-xs text-destructive">
                                                    Elige al menos un residuo para este vehículo.
                                                </p>
                                            )}
                                        </div>
                                        {rowError && <p className="text-xs text-destructive">{rowError}</p>}
                                    </fieldset>
                                );
                            })}
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            className="self-start"
                            onClick={addRow}
                            disabled={rows.length >= CLIENT_DELIVERY_MAX_VEHICLES || vehicles.length === 0}
                        >
                            <Plus />
                            Agregar vehículo
                        </Button>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="ghost"
                                disabled={submitting}
                                onClick={() => onOpenChange(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="button"
                                disabled={!complete || submitting}
                                onClick={() => parsed.success && onConfirm(parsed.data)}
                            >
                                {mode === 'accept' ? 'Sí, aceptar cotización' : 'Enviar a aprobación'}
                            </Button>
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
