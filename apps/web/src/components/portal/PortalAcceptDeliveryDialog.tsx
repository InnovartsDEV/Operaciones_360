import { useState } from 'react';
import type { ClientDeliveryConfirmation, WasteRequest } from '@repo/shared';
import { Plus } from 'lucide-react';
import { todayInBogota } from '../../lib/date-only';
import { Button } from '../ui/button';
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
    onConfirm: (delivery: ClientDeliveryConfirmation) => void;
    mode?: 'accept' | 'propose';
}) {
    const lastTrip = wasteRequest.deliveryProposal?.trips[0];
    const basePath = `/api/client-portal/organizations/${wasteRequest.organizationId}/fleet`;
    const drivers = useClientFleetDrivers(basePath, open);
    const vehicles = (wasteRequest.deliveryVehicles ?? []).filter((vehicle) => vehicle.isActive);
    const principal = vehicles.find((vehicle) => vehicle.isPrincipal) ?? vehicles[0];

    const [date, setDate] = useState<string | null>(
        wasteRequest.deliveryDate ? wasteRequest.deliveryDate.slice(0, 10) : null,
    );
    const [time, setTime] = useState<string | null>(lastTrip?.time ?? null);
    const [vehicleId, setVehicleId] = useState<string>(
        lastTrip && vehicles.some((vehicle) => vehicle.id === lastTrip.vehicleId)
            ? lastTrip.vehicleId
            : (principal?.id ?? ''),
    );
    const [driverId, setDriverId] = useState<string>(lastTrip?.driverId ?? '');
    const [creatingDriver, setCreatingDriver] = useState(false);

    const activeDrivers = (drivers.data ?? []).filter((driver) => driver.isActive);
    const minDate = todayInBogota();
    const contractStart = wasteRequest.contractStartDate?.slice(0, 10);
    const effectiveMin = contractStart && contractStart > minDate ? contractStart : minDate;
    const contractEnd = wasteRequest.contractEndDate?.slice(0, 10);
    const dateError =
        date && date < minDate
            ? 'La fecha no puede ser anterior a hoy.'
            : date && contractEnd && date > contractEnd
              ? 'La fecha debe estar dentro de la vigencia del contrato.'
              : date && contractStart && date < contractStart
                ? 'La fecha debe estar dentro de la vigencia del contrato.'
                : null;
    const complete = !!date && !!time && !!vehicleId && !!driverId && !dateError;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                {creatingDriver ? (
                    <ClientDriverForm
                        basePath={basePath}
                        onDone={(saved) => {
                            setCreatingDriver(false);
                            if (saved) setDriverId(saved.id);
                        }}
                    />
                ) : (
                    <>
                        <DialogHeader>
                            <DialogTitle>
                                {mode === 'accept' ? 'Aceptar cotización y programar entrega' : 'Proponer entrega'}
                            </DialogTitle>
                            <DialogDescription>
                                Indica cuándo, con qué vehículo y con qué conductor llevarás los residuos a
                                planta. Bioger revisará y confirmará tu entrega.
                                {mode === 'accept' && ' Una vez aceptada no podrás cambiar tu respuesta.'}
                            </DialogDescription>
                        </DialogHeader>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="accept-delivery-date">Fecha de entrega</Label>
                                <DatePicker
                                    id="accept-delivery-date"
                                    value={date}
                                    onChange={setDate}
                                    minDate={effectiveMin}
                                    aria-invalid={!!dateError}
                                />
                                {dateError && <p className="text-xs text-destructive">{dateError}</p>}
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="accept-delivery-time">Hora de entrega</Label>
                                <TimePicker id="accept-delivery-time" value={time} onChange={setTime} />
                            </div>
                            <div className="grid gap-2 sm:col-span-2">
                                <Label htmlFor="accept-delivery-vehicle">Vehículo</Label>
                                <Select value={vehicleId || undefined} onValueChange={setVehicleId}>
                                    <SelectTrigger id="accept-delivery-vehicle" className="w-full">
                                        <SelectValue placeholder="Selecciona el vehículo" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {vehicles.map((vehicle) => (
                                            <SelectItem key={vehicle.id} value={vehicle.id}>
                                                {vehicle.plate}
                                                {vehicle.isPrincipal ? ' (principal)' : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {vehicles.length === 0 && (
                                    <p className="text-xs text-destructive">
                                        Ninguno de los vehículos elegidos sigue activo. Comunícate con tu asesor.
                                    </p>
                                )}
                            </div>
                            <div className="grid gap-2 sm:col-span-2">
                                <div className="flex items-center justify-between gap-2">
                                    <Label htmlFor="accept-delivery-driver">Conductor</Label>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setCreatingDriver(true)}
                                    >
                                        <Plus />
                                        Nuevo conductor
                                    </Button>
                                </div>
                                <Select value={driverId || undefined} onValueChange={setDriverId}>
                                    <SelectTrigger id="accept-delivery-driver" className="w-full">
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
                                onClick={() =>
                                    onConfirm({
                                        date: date!,
                                        time: time!,
                                        vehicleId,
                                        driverId,
                                    })
                                }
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
