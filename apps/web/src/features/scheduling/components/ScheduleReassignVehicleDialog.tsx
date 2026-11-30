import { vehicleLabel } from '@repo/shared';
import { useMemo, useState } from 'react';
import type { ScheduleServiceRow } from '@repo/shared';
import { AlertTriangle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatDateOnly } from '@/lib/date-only';
import { useActiveVehicles, useDrivers, useScheduleServices, useVehicleAssignments } from '../api/hooks';
import { scheduleServiceTitle, STATUS_LABEL } from '../lib/schedule-labels';

export type ReassignVehicleInput = {
    toVehicleId: string;
    driverId: string;
    driverName: string;
    reason: string;
};

export function ScheduleReassignVehicleDialog({
    service,
    isOnline,
    pending,
    onSave,
    onCancel,
}: {
    service: ScheduleServiceRow;
    isOnline: boolean;
    pending: boolean;
    onSave: (input: ReassignVehicleInput) => void;
    onCancel: () => void;
}) {
    const [vehicleId, setVehicleId] = useState(service.vehicleId);
    const [driverId, setDriverId] = useState(service.driverId ?? '');
    const [reason, setReason] = useState('');

    const { data: vehicles } = useActiveVehicles();
    const { data: drivers } = useDrivers();
    const { data: assignments } = useVehicleAssignments();

    const serviceDate = service.serviceDate.slice(0, 10);

    const vehicleOptions = useMemo(
        () =>
            (vehicles ?? [])
                .filter((vehicle) => !vehicle.clientId || vehicle.clientId === service.clientId)
                .sort((a, b) => vehicleLabel(a).localeCompare(vehicleLabel(b))),
        [vehicles, service.clientId],
    );
    const driverOptions = useMemo(
        () =>
            (drivers ?? [])
                .filter(
                    (driver) =>
                        driver.isActive &&
                        !driver.deletedAt &&
                        (!driver.clientId || driver.clientId === service.clientId),
                )
                .sort((a, b) => a.name.localeCompare(b.name)),
        [drivers, service.clientId],
    );

    const vehicleChanged = vehicleId !== service.vehicleId;
    const sameVehicleQuery = useScheduleServices(
        { from: serviceDate, end: serviceDate, vehicleId, limit: 50, offset: 0 },
        isOnline && vehicleChanged,
    );
    const otherServices = vehicleChanged
        ? (sameVehicleQuery.data?.items ?? []).filter(
              (row) => row.id !== service.id && row.vehicleId === vehicleId && row.status !== 'CANCELADO',
          )
        : [];

    function handleVehicleChange(nextVehicleId: string) {
        setVehicleId(nextVehicleId);
        const assigned = (assignments ?? [])
            .filter((assignment) => assignment.vehicleId === nextVehicleId && assignment.isActive)
            .map((assignment) => driverOptions.find((driver) => driver.id === assignment.driverId))
            .filter((driver): driver is (typeof driverOptions)[number] => !!driver);
        if (assigned.length === 1) {
            setDriverId(assigned[0].id);
        } else if (assigned.length > 1 && !assigned.some((driver) => driver.id === driverId)) {
            setDriverId('');
        }
    }

    const selectedDriver = driverOptions.find((driver) => driver.id === driverId);
    const currentVehicle = vehicleOptions.find((vehicle) => vehicle.id === service.vehicleId);
    const unchanged = !vehicleChanged && driverId === (service.driverId ?? '');
    const canSave = !!selectedDriver && !!vehicleId && !!reason.trim() && !unchanged && !pending;

    return (
        <>
            <DialogHeader>
                <DialogTitle>Cambiar vehículo</DialogTitle>
                <DialogDescription>
                    {scheduleServiceTitle(service)} · {formatDateOnly(serviceDate)}. Solo cambia esta programación; los
                    demás servicios del día conservan su vehículo y conductor.
                </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4">
                <div className="grid gap-1 rounded-lg border bg-muted/30 p-3 text-sm">
                    <span className="text-xs text-muted-foreground">Asignación actual</span>
                    <span>
                        {service.vehiclePlate ?? (currentVehicle ? vehicleLabel(currentVehicle) : null) ?? 'Sin vehículo'} ·{' '}
                        {service.driverDisplayName ?? 'Sin conductor'}
                    </span>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="reassign-vehicle">Vehículo</Label>
                    <Select value={vehicleId || undefined} onValueChange={handleVehicleChange}>
                        <SelectTrigger id="reassign-vehicle" className="w-full">
                            <SelectValue placeholder="Selecciona un vehículo" />
                        </SelectTrigger>
                        <SelectContent>
                            {vehicleOptions.map((vehicle) => (
                                <SelectItem key={vehicle.id} value={vehicle.id}>
                                    {vehicleLabel(vehicle)}
                                    {vehicle.id === service.vehicleId ? ' · actual' : ''}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                {otherServices.length > 0 && (
                    <Alert>
                        <AlertTriangle />
                        <AlertTitle>
                            Este vehículo ya tiene {otherServices.length}{' '}
                            {otherServices.length === 1 ? 'servicio' : 'servicios'} ese día
                        </AlertTitle>
                        <AlertDescription>
                            <ul className="mt-1 grid gap-1">
                                {otherServices.map((row) => (
                                    <li key={row.id}>
                                        {row.pickupTime ? `${row.pickupTime} · ` : ''}
                                        {scheduleServiceTitle(row)} · {row.driverDisplayName ?? 'Sin conductor'} ·{' '}
                                        {STATUS_LABEL[row.status]}
                                    </li>
                                ))}
                            </ul>
                            <p className="mt-1">Esos servicios no se modifican.</p>
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="reassign-driver">Conductor</Label>
                    <Select value={driverId || undefined} onValueChange={setDriverId}>
                        <SelectTrigger id="reassign-driver" className="w-full">
                            <SelectValue placeholder="Selecciona un conductor" />
                        </SelectTrigger>
                        <SelectContent>
                            {driverOptions.map((driver) => (
                                <SelectItem key={driver.id} value={driver.id}>
                                    {driver.name}
                                    {driver.id === service.driverId ? ' · actual' : ''}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="reassign-reason">Motivo</Label>
                    <Textarea
                        id="reassign-reason"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Novedad mecánica, logística, etc."
                    />
                </div>
            </div>
            <DialogFooter>
                <Button type="button" variant="ghost" onClick={onCancel}>
                    Cancelar
                </Button>
                <Button
                    type="button"
                    disabled={!canSave}
                    onClick={() =>
                        selectedDriver &&
                        onSave({
                            toVehicleId: vehicleId,
                            driverId: selectedDriver.id,
                            driverName: selectedDriver.name,
                            reason: reason.trim(),
                        })
                    }
                >
                    {pending ? 'Guardando…' : 'Guardar cambio'}
                </Button>
            </DialogFooter>
        </>
    );
}
