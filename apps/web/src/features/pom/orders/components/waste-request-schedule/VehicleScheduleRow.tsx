import { vehicleLabel } from '@repo/shared';
import { newUuid } from "@/lib/uuid";
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Driver, Vehicle, VehicleAvailability, VehicleAvailabilitySummary } from '@repo/shared';
import { AlertCircle, Trash2 } from 'lucide-react';
import { apiClient } from '../../../../../lib/api-client';
import { cn } from '../../../../../lib/utils';
import { Button } from '../../../../../components/ui/button';
import { Input } from '../../../../../components/ui/input';
import { Label } from '../../../../../components/ui/label';
import { DatePicker } from '../../../../../components/ui/date-picker';
import { TimePicker } from '../../../../../components/ui/time-picker';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../../components/ui/select';
import { capacityHint, formatLoad, servicesCountLabel } from './capacity';

export type VehicleScheduleRowValue = {
    key: string;
    vehicleId: string;
    driverId: string;
    driverName: string;
    pickupDate: string;
    pickupTime: string;
};

export function emptyVehicleScheduleRow(pickupDate = ''): VehicleScheduleRowValue {
    return {
        key: newUuid(),
        vehicleId: '',
        driverId: '',
        driverName: '',
        pickupDate,
        pickupTime: '',
    };
}

export function isVehicleScheduleRowFilled(row: VehicleScheduleRowValue): boolean {
    return !!row.vehicleId && !!row.pickupDate && !!row.pickupTime && !!row.driverName.trim();
}

export function VehicleScheduleRow({
    wasteRequestId,
    index,
    row,
    vehicles,
    assignedDriversFor,
    minDate,
    excludeServiceId,
    error,
    sharedLoad,
    onChange,
    onRemove,
    onBlockedChange,
}: {
    wasteRequestId: string;
    index: number;
    row: VehicleScheduleRowValue;
    vehicles: Vehicle[];
    assignedDriversFor: (vehicleId: string) => Driver[];
    minDate: string;
    excludeServiceId?: string;
    error?: string | null;
    sharedLoad?: boolean;
    onChange: (patch: Partial<VehicleScheduleRowValue>) => void;
    onRemove?: () => void;
    onBlockedChange: (blocked: boolean) => void;
}) {
    const prefix = `wr-vehicle-${row.key}`;
    const serviceParam = excludeServiceId ? `&serviceId=${excludeServiceId}` : '';
    const timeParam = row.pickupTime ? `&pickupTime=${row.pickupTime}` : '';

    const summariesQuery = useQuery({
        queryKey: ['waste-request-vehicles-availability', wasteRequestId, row.pickupDate, row.pickupTime, excludeServiceId],
        queryFn: () =>
            apiClient.get<VehicleAvailabilitySummary[]>(
                `/api/orders/${wasteRequestId}/vehicles-availability?date=${row.pickupDate}${timeParam}${serviceParam}`,
            ),
        enabled: !!row.pickupDate,
    });
    const summaryByVehicle = new Map((summariesQuery.data ?? []).map((summary) => [summary.vehicleId, summary]));

    const availabilityQuery = useQuery({
        queryKey: ['waste-request-availability', wasteRequestId, row.vehicleId, row.pickupDate, row.pickupTime, excludeServiceId],
        queryFn: () =>
            apiClient.get<VehicleAvailability>(
                `/api/orders/${wasteRequestId}/vehicle-availability?vehicleId=${row.vehicleId}&date=${row.pickupDate}${timeParam}${serviceParam}`,
            ),
        enabled: !!row.vehicleId && !!row.pickupDate,
    });
    const timeConflict = availabilityQuery.data?.timeConflict ?? null;
    const blocked = !!timeConflict || availabilityQuery.isFetching;

    useEffect(() => {
        onBlockedChange(blocked);
    }, [blocked, onBlockedChange]);

    const assignedDrivers = row.vehicleId ? assignedDriversFor(row.vehicleId) : [];
    const selectedSummary = row.vehicleId ? summaryByVehicle.get(row.vehicleId) : undefined;
    const selectedHint = selectedSummary ? capacityHint(selectedSummary) : null;

    function handleVehicleChange(vehicleId: string) {
        const drivers = assignedDriversFor(vehicleId);
        onChange({
            vehicleId,
            driverId: drivers.length === 1 ? drivers[0].id : '',
            driverName: drivers.length === 1 ? drivers[0].name : '',
        });
    }

    return (
        <fieldset
            className={cn(
                'grid gap-3 rounded-md border border-border p-3',
                (error || timeConflict) && 'border-destructive/60',
            )}
        >
            <legend className="flex w-full items-center justify-between gap-2 px-1 text-sm font-medium">
                <span>Vehículo {index + 1}</span>
                {onRemove && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={onRemove}
                        aria-label={`Quitar vehículo ${index + 1}`}
                    >
                        <Trash2 className="size-4" />
                    </Button>
                )}
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                    <Label htmlFor={`${prefix}-date`}>Fecha</Label>
                    <DatePicker
                        id={`${prefix}-date`}
                        minDate={minDate}
                        value={row.pickupDate}
                        onChange={(value) => onChange({ pickupDate: value ?? '' })}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor={`${prefix}-time`}>Hora</Label>
                    <TimePicker
                        id={`${prefix}-time`}
                        value={row.pickupTime}
                        onChange={(value) => onChange({ pickupTime: value })}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor={`${prefix}-vehicle`}>Vehículo</Label>
                    <Select value={row.vehicleId || undefined} onValueChange={handleVehicleChange} disabled={!row.pickupDate}>
                        <SelectTrigger id={`${prefix}-vehicle`} className="w-full">
                            <SelectValue placeholder={row.pickupDate ? 'Selecciona un vehículo' : 'Elige primero la fecha'}>
                                {(() => { const found = vehicles.find((vehicle) => vehicle.id === row.vehicleId); return found ? vehicleLabel(found) : null; })()}
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                            {vehicles.map((vehicle) => {
                                const summary = summaryByVehicle.get(vehicle.id);
                                const hint = summary ? capacityHint(summary) : null;
                                return (
                                    <SelectItem key={vehicle.id} value={vehicle.id}>
                                        <span className="flex w-full items-center justify-between gap-3">
                                            <span className="truncate">
                                                {vehicleLabel(vehicle)}
                                                {vehicle.name ? ` — ${vehicle.name}` : ''}
                                            </span>
                                            {summary && hint && (
                                                <span className="shrink-0 text-xs text-muted-foreground">
                                                    {hint.text} · {servicesCountLabel(summary.servicesCount)}
                                                </span>
                                            )}
                                        </span>
                                    </SelectItem>
                                );
                            })}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor={`${prefix}-driver`}>Conductor</Label>
                    {assignedDrivers.length > 1 ? (
                        <Select
                            value={row.driverId || undefined}
                            onValueChange={(driverId) =>
                                onChange({
                                    driverId,
                                    driverName: assignedDrivers.find((driver) => driver.id === driverId)?.name ?? '',
                                })
                            }
                        >
                            <SelectTrigger id={`${prefix}-driver`} className="w-full">
                                <SelectValue placeholder="Selecciona un conductor" />
                            </SelectTrigger>
                            <SelectContent>
                                {assignedDrivers.map((driver) => (
                                    <SelectItem key={driver.id} value={driver.id}>
                                        {driver.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    ) : (
                        <Input
                            id={`${prefix}-driver`}
                            value={row.driverName}
                            onChange={(event) => onChange({ driverName: event.target.value, driverId: '' })}
                            placeholder={
                                row.vehicleId && assignedDrivers.length === 0
                                    ? 'Este vehículo no tiene conductor asignado'
                                    : undefined
                            }
                        />
                    )}
                </div>
            </div>
            {row.vehicleId && row.pickupDate && (
                <p className="text-xs text-muted-foreground">
                    {availabilityQuery.data
                        ? `Carga de la solicitud: ${formatLoad(availabilityQuery.data.estimatedNewLoad, availabilityQuery.data.maxCapacityUnit)}${sharedLoad ? ' (se reparte entre los vehículos)' : ''}`
                        : 'Consultando disponibilidad…'}
                    {selectedHint ? ` · ${selectedHint.text}` : ''}
                </p>
            )}
            {timeConflict && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-destructive">
                    <AlertCircle className="size-3.5" />
                    El vehículo ya tiene el servicio {timeConflict.label} a las {timeConflict.pickupTime}.
                </p>
            )}
            {error && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-destructive">
                    <AlertCircle className="size-3.5" />
                    {error}
                </p>
            )}
        </fieldset>
    );
}
