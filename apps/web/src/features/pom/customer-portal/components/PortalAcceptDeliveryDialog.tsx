import { newUuid } from "@/lib/uuid";
import { useState } from 'react';
import {
    CLIENT_DELIVERY_MAX_VEHICLES,
    DELIVERY_WINDOW_HELP_TEXT,
    clientDeliveryWindowPlanSchema,
    type ClientDeliveryWindowPlan,
    type WasteRequest,
} from '@repo/shared';
import { Plus, Trash2 } from 'lucide-react';
import { todayInBogota } from '../../../../lib/date-only';
import { cn } from '../../../../lib/utils';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { DatePicker } from '../../../../components/ui/date-picker';
import {
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '../../../../components/ui/dialog';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { TimePicker } from '../../../../components/ui/time-picker';
import { ResponsiveDialog, ResponsiveDialogContent } from '../../../../components/responsive-dialog';
import { ClientDriverForm } from '../../../../components/client-fleet/ClientDriverForm';
import { useClientFleetDrivers } from '../../../../components/client-fleet/client-fleet-api';
import { useOrganizationName } from "../../../../lib/organization-name";
import { usePortalTerms } from '../lib/portal-terms';

export type PortalDeliveryDialogMode = 'accept' | 'propose' | 'add';

type DeliveryRow = {
    key: string;
    startDate: string | null;
    endDate: string | null;
    startTime: string | null;
    endTime: string | null;
    vehicleId: string;
    driverId: string;
    wasteTypeIds: string[];
};

const TITLES: Record<PortalDeliveryDialogMode, string> = {
    accept: 'Aceptar cotización y solicitar entrega',
    propose: 'Solicitar entrega',
    add: 'Agregar vehículo',
};

function requestWastes(wasteRequest: WasteRequest, fallbackName: string) {
    const seen = new Set<string>();
    return wasteRequest.items.flatMap((item) => {
        if (seen.has(item.wasteTypeId)) return [];
        seen.add(item.wasteTypeId);
        return [{ id: item.wasteTypeId, name: item.wasteType?.name ?? fallbackName }];
    });
}

function emptyRow(vehicleId: string, wasteTypeIds: string[], startDate: string | null = null): DeliveryRow {
    return {
        key: newUuid(),
        startDate,
        endDate: null,
        startTime: null,
        endTime: null,
        vehicleId,
        driverId: '',
        wasteTypeIds,
    };
}

function initialRows(
    wasteRequest: WasteRequest,
    mode: PortalDeliveryDialogMode,
    vehicleIds: string[],
    allWasteTypeIds: string[],
): DeliveryRow[] {
    if (mode === 'add') {
        const busy = new Set(
            (wasteRequest.deliveryWindows ?? [])
                .filter((window) => window.status === 'ACTIVA')
                .map((window) => window.vehicleId),
        );
        return [emptyRow(vehicleIds.find((id) => !busy.has(id)) ?? '', allWasteTypeIds)];
    }
    const previous =
        wasteRequest.deliveryProposal?.status === 'APROBADA' ? [] : (wasteRequest.deliveryProposal?.trips ?? []);
    if (previous.length > 0) {
        return previous.map((trip) => ({
            key: trip.id,
            startDate: trip.date ? trip.date.slice(0, 10) : null,
            endDate: trip.windowEndDate ? trip.windowEndDate.slice(0, 10) : null,
            startTime: trip.time,
            endTime: trip.windowEndTime,
            vehicleId: vehicleIds.includes(trip.vehicleId) ? trip.vehicleId : '',
            driverId: trip.driverId ?? '',
            wasteTypeIds: trip.wastes
                .map((waste) => waste.wasteTypeId)
                .filter((id) => allWasteTypeIds.includes(id)),
        }));
    }
    const principal = wasteRequest.deliveryVehicles?.find((vehicle) => vehicle.isPrincipal && vehicle.isActive);
    return [
        emptyRow(
            principal?.id ?? vehicleIds[0] ?? '',
            allWasteTypeIds,
            wasteRequest.deliveryDate ? wasteRequest.deliveryDate.slice(0, 10) : null,
        ),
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
    onConfirm: (delivery: ClientDeliveryWindowPlan) => void;
    mode?: PortalDeliveryDialogMode;
}) {
    const terms = usePortalTerms();
    const organizationName = useOrganizationName();
    const basePath = `/api/customer-portal/organizations/${wasteRequest.organizationId}/fleet`;
    const drivers = useClientFleetDrivers(basePath, open);
    const vehicles = (wasteRequest.deliveryVehicles ?? []).filter((vehicle) => vehicle.isActive);
    const wastes = requestWastes(wasteRequest, terms.itemTitle);
    const allWasteTypeIds = wastes.map((waste) => waste.id);

    const [rows, setRows] = useState<DeliveryRow[]>(() =>
        initialRows(
            wasteRequest,
            mode,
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

    const dateErrorOf = (date: string | null, field: 'desde' | 'hasta') =>
        field === 'desde' && date && date < minDate
            ? 'La fecha desde no puede ser anterior a hoy.'
            : date && ((contractEnd && date > contractEnd) || (contractStart && date < contractStart))
              ? 'La fecha debe estar dentro de la vigencia del contrato.'
              : null;

    const plan: ClientDeliveryWindowPlan = {
        vehicles: rows.map((row) => ({
            vehicleId: row.vehicleId,
            driverId: row.driverId,
            startDate: row.startDate ?? '',
            endDate: row.endDate ?? '',
            startTime: row.startTime ?? '',
            endTime: row.endTime ?? '',
            wastes: row.wasteTypeIds.map((wasteTypeId) => ({ wasteTypeId })),
        })),
    };
    const parsed = clientDeliveryWindowPlanSchema.safeParse(plan);
    const rowErrors = new Map<number, string>();
    let planError: string | null = null;
    if (!parsed.success) {
        for (const issue of parsed.error.issues) {
            if (issue.code !== 'custom') continue;
            if (typeof issue.path[1] === 'number') {
                if (!rowErrors.has(issue.path[1])) rowErrors.set(issue.path[1], issue.message);
            } else {
                planError = issue.message;
            }
        }
    }
    const complete =
        parsed.success &&
        rows.every((row) => !dateErrorOf(row.startDate, 'desde') && !dateErrorOf(row.endDate, 'hasta'));

    const updateRow = (key: string, patch: Partial<DeliveryRow>) =>
        setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    const toggleWaste = (row: DeliveryRow, wasteTypeId: string) =>
        updateRow(row.key, {
            wasteTypeIds: row.wasteTypeIds.includes(wasteTypeId)
                ? row.wasteTypeIds.filter((id) => id !== wasteTypeId)
                : [...row.wasteTypeIds, wasteTypeId],
        });
    const addRow = () => setRows((current) => [...current, emptyRow('', allWasteTypeIds)]);

    return (
        <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
            <ResponsiveDialogContent size="wide">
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
                            <DialogTitle>{TITLES[mode]}</DialogTitle>
                            <DialogDescription>
                                Indica cada vehículo que llevará {terms.items} a planta: entre qué fechas y en qué horario
                                puede ingresar, con qué conductor y qué {terms.items} lleva. {organizationName} revisará y confirmará tu
                                entrega.
                                {mode === 'accept' && ' Una vez aceptada no podrás cambiar tu respuesta.'}
                            </DialogDescription>
                        </DialogHeader>
                        <p className="text-sm text-muted-foreground">{DELIVERY_WINDOW_HELP_TEXT}</p>
                        {vehicles.length === 0 && (
                            <p className="text-xs text-destructive">
                                Ninguno de los vehículos elegidos sigue activo. Comunícate con tu asesor.
                            </p>
                        )}
                        <div className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto pr-1">
                            {rows.map((row, index) => {
                                const prefix = `delivery-${row.key}`;
                                const startError = dateErrorOf(row.startDate, 'desde');
                                const endError = dateErrorOf(row.endDate, 'hasta');
                                const rowError = rowErrors.get(index);
                                return (
                                    <fieldset
                                        key={row.key}
                                        className={cn(
                                            'grid gap-3 rounded-md border border-border p-3',
                                            (startError || endError || rowError) && 'border-destructive/60',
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
                                                <Label htmlFor={`${prefix}-start-date`}>Desde</Label>
                                                <DatePicker
                                                    id={`${prefix}-start-date`}
                                                    value={row.startDate}
                                                    onChange={(startDate) => updateRow(row.key, { startDate })}
                                                    minDate={effectiveMin}
                                                    aria-invalid={!!startError}
                                                />
                                                {startError && <p className="text-xs text-destructive">{startError}</p>}
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label htmlFor={`${prefix}-end-date`}>Hasta</Label>
                                                <DatePicker
                                                    id={`${prefix}-end-date`}
                                                    value={row.endDate}
                                                    onChange={(endDate) => updateRow(row.key, { endDate })}
                                                    minDate={row.startDate && row.startDate > effectiveMin ? row.startDate : effectiveMin}
                                                    aria-invalid={!!endError}
                                                />
                                                {endError && <p className="text-xs text-destructive">{endError}</p>}
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label htmlFor={`${prefix}-start-time`}>Hora inicio</Label>
                                                <TimePicker
                                                    id={`${prefix}-start-time`}
                                                    value={row.startTime}
                                                    onChange={(startTime) => updateRow(row.key, { startTime })}
                                                />
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label htmlFor={`${prefix}-end-time`}>Hora fin</Label>
                                                <TimePicker
                                                    id={`${prefix}-end-time`}
                                                    value={row.endTime}
                                                    onChange={(endTime) => updateRow(row.key, { endTime })}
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
                                            <span className="text-sm font-medium">{terms.itemsTitle} que lleva</span>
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
                                                    Elige al menos un {terms.item} para este vehículo.
                                                </p>
                                            )}
                                        </div>
                                        {rowError && <p className="text-xs text-destructive">{rowError}</p>}
                                    </fieldset>
                                );
                            })}
                        </div>
                        {planError && <p className="text-xs text-destructive">{planError}</p>}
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
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}
