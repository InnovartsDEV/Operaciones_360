import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    DELIVERY_WINDOW_END_DATE_MESSAGE,
    DELIVERY_WINDOW_END_TIME_MESSAGE,
    type ClientDeliveryWindow,
    type ClientFleet,
    type WasteRequest,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { formatDateOnly, todayInBogota } from '../../../../lib/date-only';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DatePicker } from '../../../../components/ui/date-picker';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { Textarea } from '../../../../components/ui/textarea';
import { TimePicker } from '../../../../components/ui/time-picker';

async function refreshRequest(queryClient: ReturnType<typeof useQueryClient>, wasteRequestId: string) {
    await Promise.all([
        queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey }),
        queryClient.invalidateQueries({ queryKey: ['waste-request', wasteRequestId] }),
    ]);
}

export function DeliveryWindowEditForm({
    wasteRequest,
    window,
    onDone,
}: {
    wasteRequest: WasteRequest;
    window: ClientDeliveryWindow;
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    const [vehicleId, setVehicleId] = useState(window.vehicleId);
    const [driverId, setDriverId] = useState(window.driverId);
    const [startDate, setStartDate] = useState<string | null>(window.startDate);
    const [endDate, setEndDate] = useState<string | null>(window.endDate);
    const [startTime, setStartTime] = useState<string | null>(window.startTime);
    const [endTime, setEndTime] = useState<string | null>(window.endTime);

    const fleet = useQuery({
        queryKey: ['client-fleet-active', wasteRequest.clientId],
        queryFn: () => apiClient.get<ClientFleet>(`/api/clients/${wasteRequest.clientId}/fleet`),
    });
    const vehicles = (fleet.data?.vehicles ?? [])
        .filter(
            (vehicle) =>
                vehicle.isActive &&
                (wasteRequest.deliveryVehicleIds.length === 0 || wasteRequest.deliveryVehicleIds.includes(vehicle.id)),
        )
        .map((vehicle) => ({ id: vehicle.id, label: vehicle.plate }));
    const vehicleOptions = vehicles.some((option) => option.id === window.vehicleId)
        ? vehicles
        : [...vehicles, { id: window.vehicleId, label: window.vehiclePlate }];
    const drivers = (fleet.data?.drivers ?? [])
        .filter((driver) => driver.isActive)
        .map((driver) => ({ id: driver.id, label: driver.name }));
    const driverOptions = drivers.some((option) => option.id === window.driverId)
        ? drivers
        : [...drivers, { id: window.driverId, label: window.driverName }];

    const today = todayInBogota();
    const rangeError =
        startDate && endDate && endDate < startDate
            ? DELIVERY_WINDOW_END_DATE_MESSAGE
            : startTime && endTime && endTime <= startTime
              ? DELIVERY_WINDOW_END_TIME_MESSAGE
              : null;
    const complete = !!vehicleId && !!driverId && !!startDate && !!endDate && !!startTime && !!endTime && !rangeError;

    const save = useMutation({
        mutationFn: () =>
            apiClient.patch<WasteRequest>(`/api/orders/${wasteRequest.id}/delivery-windows/${window.id}`, {
                vehicleId,
                driverId,
                startDate,
                endDate,
                startTime,
                endTime,
            }),
        onSuccess: async () => {
            toast.success('Franja de ingreso actualizada.');
            await refreshRequest(queryClient, wasteRequest.id);
            onDone();
        },
    });

    return (
        <>
            <DialogHeader>
                <DialogTitle>Editar franja de ingreso</DialogTitle>
                <DialogDescription>
                    {window.vehiclePlate} · del {formatDateOnly(window.startDate)} al {formatDateOnly(window.endDate)},
                    de {window.startTime} a {window.endTime}.
                </DialogDescription>
            </DialogHeader>
            <form
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (complete) save.mutate();
                }}
            >
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo actualizar la franja.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                        <Label htmlFor="window-vehicle">Vehículo</Label>
                        <Select value={vehicleId} onValueChange={setVehicleId}>
                            <SelectTrigger id="window-vehicle" className="w-full">
                                <SelectValue placeholder="Selecciona" />
                            </SelectTrigger>
                            <SelectContent>
                                {vehicleOptions.map((option) => (
                                    <SelectItem key={option.id} value={option.id}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="window-driver">Conductor</Label>
                        <Select value={driverId} onValueChange={setDriverId}>
                            <SelectTrigger id="window-driver" className="w-full">
                                <SelectValue placeholder="Selecciona" />
                            </SelectTrigger>
                            <SelectContent>
                                {driverOptions.map((option) => (
                                    <SelectItem key={option.id} value={option.id}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="window-start-date">Desde</Label>
                        <DatePicker id="window-start-date" value={startDate} onChange={(value) => setStartDate(value ?? null)} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="window-end-date">Hasta</Label>
                        <DatePicker
                            id="window-end-date"
                            value={endDate}
                            minDate={startDate && startDate > today ? startDate : today}
                            onChange={(value) => setEndDate(value ?? null)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="window-start-time">Hora inicio</Label>
                        <TimePicker id="window-start-time" value={startTime} onChange={(value) => setStartTime(value ?? null)} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="window-end-time">Hora fin</Label>
                        <TimePicker id="window-end-time" value={endTime} onChange={(value) => setEndTime(value ?? null)} />
                    </div>
                    {rangeError && <p className="text-xs text-destructive sm:col-span-2">{rangeError}</p>}
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone} disabled={save.isPending}>
                        Volver
                    </Button>
                    <Button type="submit" disabled={!complete || save.isPending}>
                        {save.isPending ? 'Guardando…' : 'Guardar franja'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}

export function DeliveryWindowCancelForm({
    wasteRequest,
    window,
    onDone,
}: {
    wasteRequest: WasteRequest;
    window: ClientDeliveryWindow;
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    const [reason, setReason] = useState('');

    const cancel = useMutation({
        mutationFn: () =>
            apiClient.post<WasteRequest>(`/api/orders/${wasteRequest.id}/delivery-windows/${window.id}/cancel`, {
                reason: reason.trim(),
            }),
        onSuccess: async () => {
            toast.success('Franja de ingreso cancelada.');
            await refreshRequest(queryClient, wasteRequest.id);
            onDone();
        },
    });

    return (
        <>
            <DialogHeader>
                <DialogTitle>Cancelar franja de ingreso</DialogTitle>
                <DialogDescription>
                    {window.vehiclePlate} · del {formatDateOnly(window.startDate)} al {formatDateOnly(window.endDate)}.
                    El vehículo ya no podrá ingresar a báscula con esta franja.
                </DialogDescription>
            </DialogHeader>
            <form
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (reason.trim()) cancel.mutate();
                }}
            >
                {cancel.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(cancel.error as ApiError).message ?? 'No se pudo cancelar la franja.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="cancel-window-reason">Motivo</Label>
                    <Textarea
                        id="cancel-window-reason"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        maxLength={1000}
                        required
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone} disabled={cancel.isPending}>
                        Volver
                    </Button>
                    <Button type="submit" variant="destructive" disabled={!reason.trim() || cancel.isPending}>
                        {cancel.isPending ? 'Cancelando…' : 'Cancelar franja'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
