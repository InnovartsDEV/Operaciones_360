import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    deliveryProposalSentMessage,
    requestDeliveryWindowChangeSchema,
    type ClientDeliveryWindow,
    type DeliveryProposal,
    type RequestDeliveryWindowChange,
    type WasteRequest,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { formatDateOnly, todayInBogota } from '../../../../lib/date-only';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DatePicker } from '../../../../components/ui/date-picker';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { Textarea } from '../../../../components/ui/textarea';
import { TimePicker } from '../../../../components/ui/time-picker';
import { useClientFleetDrivers } from '../../../../components/client-fleet/client-fleet-api';
import { useOrganizationName } from '../../../../lib/organization-name';

export function PortalDeliveryWindowChangeForm({
    wasteRequest,
    window,
    onDone,
}: {
    wasteRequest: WasteRequest;
    window: ClientDeliveryWindow;
    onDone: () => void;
}) {
    const organizationName = useOrganizationName();
    const queryClient = useQueryClient();
    const basePath = `/api/customer-portal/organizations/${wasteRequest.organizationId}/fleet`;
    const drivers = useClientFleetDrivers(basePath, true);
    const vehicles = (wasteRequest.deliveryVehicles ?? []).filter((vehicle) => vehicle.isActive);
    const activeDrivers = (drivers.data ?? []).filter((driver) => driver.isActive);

    const [vehicleId, setVehicleId] = useState(window.vehicleId);
    const [driverId, setDriverId] = useState(window.driverId);
    const [startDate, setStartDate] = useState<string | null>(window.startDate);
    const [endDate, setEndDate] = useState<string | null>(window.endDate);
    const [startTime, setStartTime] = useState<string | null>(window.startTime);
    const [endTime, setEndTime] = useState<string | null>(window.endTime);
    const [observations, setObservations] = useState('');

    const today = todayInBogota();
    const body: RequestDeliveryWindowChange = {
        replacesDeliveryWindowId: window.id,
        vehicleId,
        driverId,
        startDate: startDate ?? '',
        endDate: endDate ?? '',
        startTime: startTime ?? '',
        endTime: endTime ?? '',
        observations: observations.trim() || null,
    };
    const parsed = requestDeliveryWindowChangeSchema.safeParse(body);
    const rangeError = parsed.success
        ? null
        : (parsed.error.issues.find((issue) => issue.code === 'custom')?.message ?? null);
    const startError = startDate && startDate < today ? 'La fecha desde no puede ser anterior a hoy.' : null;
    const complete = parsed.success && !startError;

    const send = useMutation({
        mutationFn: () =>
            apiClient.post<DeliveryProposal>(
                `/api/customer-portal/waste-requests/${wasteRequest.id}/delivery-window-change`,
                body,
            ),
        onSuccess: async () => {
            toast.success(deliveryProposalSentMessage(organizationName));
            await queryClient.invalidateQueries({ queryKey: ['client-portal-waste-request', wasteRequest.id] });
            onDone();
        },
    });

    return (
        <>
            <DialogHeader>
                <DialogTitle>Solicitar cambio de franja</DialogTitle>
                <DialogDescription>
                    Hoy {window.vehiclePlate} puede ingresar del {formatDateOnly(window.startDate)} al{' '}
                    {formatDateOnly(window.endDate)}, de {window.startTime} a {window.endTime}. La franja actual sigue
                    vigente hasta que {organizationName} apruebe el cambio.
                </DialogDescription>
            </DialogHeader>
            <form
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (complete) send.mutate();
                }}
            >
                {send.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(send.error as ApiError).message ?? 'No se pudo enviar el cambio.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                        <Label htmlFor="window-change-start-date">Desde</Label>
                        <DatePicker
                            id="window-change-start-date"
                            value={startDate}
                            minDate={today}
                            onChange={(value) => setStartDate(value ?? null)}
                        />
                        {startError && <p className="text-xs text-destructive">{startError}</p>}
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="window-change-end-date">Hasta</Label>
                        <DatePicker
                            id="window-change-end-date"
                            value={endDate}
                            minDate={startDate && startDate > today ? startDate : today}
                            onChange={(value) => setEndDate(value ?? null)}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="window-change-start-time">Hora inicio</Label>
                        <TimePicker
                            id="window-change-start-time"
                            value={startTime}
                            onChange={(value) => setStartTime(value ?? null)}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="window-change-end-time">Hora fin</Label>
                        <TimePicker
                            id="window-change-end-time"
                            value={endTime}
                            onChange={(value) => setEndTime(value ?? null)}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="window-change-vehicle">Vehículo</Label>
                        <Select value={vehicleId} onValueChange={setVehicleId}>
                            <SelectTrigger id="window-change-vehicle" className="w-full">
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
                        <Label htmlFor="window-change-driver">Conductor</Label>
                        <Select value={driverId} onValueChange={setDriverId}>
                            <SelectTrigger id="window-change-driver" className="w-full">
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
                    {rangeError && <p className="text-xs text-destructive sm:col-span-2">{rangeError}</p>}
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="window-change-observations">Observaciones (opcional)</Label>
                    <Textarea
                        id="window-change-observations"
                        value={observations}
                        maxLength={1000}
                        onChange={(event) => setObservations(event.target.value)}
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone} disabled={send.isPending}>
                        Volver
                    </Button>
                    <Button type="submit" disabled={!complete || send.isPending}>
                        {send.isPending ? 'Enviando…' : 'Enviar a aprobación'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
