import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    Driver,
    ScheduleWasteRequest,
    VehicleAvailability,
    WasteRequest,
    WasteRequestCarteraStatus,
} from '@repo/shared';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import {
    useActiveVehicles,
    useDrivers,
    useVehicleAssignments,
    assignmentToast,
    schedulingKeys,
} from '../../features/scheduling';
import { wasteRequestsQueryKey } from './WasteRequestForm';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../ui/select';
import { useOnlineStatus } from '../../hooks/use-online-status';

const DEFAULT_DURATION_MINUTES = 60;

function toISODate(value: string): string {
    return value.slice(0, 10);
}

function todayISODate(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function addMinutesToTime(hhmm: string, minutes: number): string {
    const [h, m] = hhmm.split(':').map(Number);
    const total = (h * 60 + m + minutes) % (24 * 60);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function WasteRequestScheduleForm({
    wasteRequest,
    onDone,
}: {
    wasteRequest: WasteRequest;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [vehicleId, setVehicleId] = useState('');
    const [driverName, setDriverName] = useState('');
    const [driverId, setDriverId] = useState('');
    const requestedDate = wasteRequest.pickupStartDate
        ? toISODate(wasteRequest.pickupStartDate)
        : '';
    const today = todayISODate();
    const requestedDateIsPast = !!requestedDate && requestedDate < today;
    const [pickupDate, setPickupDate] = useState(requestedDate);
    const [pickupTime, setPickupTime] = useState('');
    const [durationMinutes, setDurationMinutes] = useState(DEFAULT_DURATION_MINUTES);
    const [notificationEmail, setNotificationEmail] = useState('');

    const { data: activeVehicles } = useActiveVehicles();
    const { data: assignments } = useVehicleAssignments();
    const { data: drivers } = useDrivers();
    const driverById = new Map((drivers ?? []).map((d) => [d.id, d]));
    const assignedDriversFor = (vId: string) =>
        (assignments ?? [])
            .filter((a) => a.vehicleId === vId && a.isActive)
            .map((a) => driverById.get(a.driverId))
            .filter((d): d is Driver => !!d);
    const assignedDrivers = assignedDriversFor(vehicleId);

    function handleVehicleChange(newVehicleId: string) {
        setVehicleId(newVehicleId);
        const drivers = assignedDriversFor(newVehicleId);
        setDriverName(drivers.length === 1 ? drivers[0].name : '');
        setDriverId(drivers.length === 1 ? drivers[0].id : '');
    }

    const availabilityQuery = useQuery({
        queryKey: [
            'waste-request-availability',
            wasteRequest.id,
            vehicleId,
            pickupDate,
            pickupTime,
            durationMinutes,
        ],
        queryFn: () =>
            apiClient.get<VehicleAvailability>(
                `/api/waste-requests/${wasteRequest.id}/vehicle-availability?vehicleId=${vehicleId}&date=${pickupDate}&pickupTime=${pickupTime}&durationMinutes=${durationMinutes}`,
            ),
        enabled: !!vehicleId && !!pickupDate && !!pickupTime,
    });
    const availability = availabilityQuery.data;
    const timeConflict = availability?.timeConflict ?? null;

    const carteraQuery = useQuery({
        queryKey: ['waste-request-cartera-status', wasteRequest.id],
        queryFn: () =>
            apiClient.get<WasteRequestCarteraStatus>(
                `/api/waste-requests/${wasteRequest.id}/cartera-status`,
            ),
    });
    const carteraHasOverdue = carteraQuery.data?.hasOverdue ?? false;

    useEffect(() => {
        if (carteraQuery.data?.hasOverdue) {
            toast.warning(
                'Cliente con cartera pendiente en Siesa. No se puede programar el servicio.',
            );
        }
    }, [carteraQuery.data?.hasOverdue]);

    const isValid =
        !!vehicleId &&
        !!driverName.trim() &&
        !!pickupDate &&
        !!pickupTime &&
        !timeConflict &&
        !carteraHasOverdue;

    const save = useMutation({
        mutationFn: () => {
            const body: ScheduleWasteRequest = {
                vehicleId,
                driverId: driverId || undefined,
                driverName: driverName.trim(),
                pickupDate,
                pickupTime,
                durationMinutes,
                notificationEmail: notificationEmail.trim() || undefined,
            };
            return apiClient.patchWithMeta<WasteRequest>(
                `/api/waste-requests/${wasteRequest.id}/confirm-scheduling`,
                body,
            );
        },
        onSuccess: async ({ meta }) => {
            assignmentToast('Programación confirmada.', meta?.notification);
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({
                queryKey: ['waste-request', wasteRequest.id],
            });
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.routeSchedule() });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!isValid) return;
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Programar recolección</DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio} — registra el vehículo, el conductor, la fecha y la
                    hora de recolección.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo confirmar la programación.'}
                        </AlertDescription>
                    </Alert>
                )}
                {carteraHasOverdue && (
                    <Alert variant="destructive">
                        <AlertTriangle />
                        <AlertDescription>
                            Cliente con cartera pendiente en Siesa. No se puede programar el servicio.
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="wr-schedule-vehicle">Vehículo</Label>
                    <Select value={vehicleId || undefined} onValueChange={handleVehicleChange}>
                        <SelectTrigger id="wr-schedule-vehicle" className="w-full">
                            <SelectValue placeholder="Selecciona un vehículo" />
                        </SelectTrigger>
                        <SelectContent>
                            {activeVehicles?.map((v) => (
                                <SelectItem key={v.id} value={v.id}>
                                    {v.plate}
                                    {v.name ? ` — ${v.name}` : ''}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wr-schedule-driver">Conductor</Label>
                    {assignedDrivers.length > 1 ? (
                        <Select
                            value={driverId || undefined}
                            onValueChange={(id) => {
                                setDriverId(id);
                                setDriverName(assignedDrivers.find((d) => d.id === id)?.name ?? '');
                            }}
                        >
                            <SelectTrigger id="wr-schedule-driver" className="w-full">
                                <SelectValue placeholder="Selecciona un conductor" />
                            </SelectTrigger>
                            <SelectContent>
                                {assignedDrivers.map((d) => (
                                    <SelectItem key={d.id} value={d.id}>
                                        {d.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    ) : (
                        <Input
                            id="wr-schedule-driver"
                            value={driverName}
                            onChange={(e) => {
                                setDriverName(e.target.value);
                                setDriverId('');
                            }}
                            placeholder={
                                vehicleId && assignedDrivers.length === 0
                                    ? 'Este vehículo no tiene conductor asignado'
                                    : undefined
                            }
                            required
                        />
                    )}
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                    <div className="grid gap-2">
                        <Label htmlFor="wr-schedule-date">Fecha</Label>
                        <Input
                            id="wr-schedule-date"
                            type="date"
                            min={today}
                            value={pickupDate}
                            onChange={(e) => setPickupDate(e.target.value)}
                            required
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="wr-schedule-time">Hora</Label>
                        <Input
                            id="wr-schedule-time"
                            type="time"
                            value={pickupTime}
                            onChange={(e) => setPickupTime(e.target.value)}
                            required
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="wr-schedule-duration">Duración (min)</Label>
                        <Input
                            id="wr-schedule-duration"
                            type="number"
                            min={15}
                            max={480}
                            step={15}
                            value={durationMinutes}
                            onChange={(e) => setDurationMinutes(Number(e.target.value))}
                            required
                        />
                    </div>
                </div>
                {requestedDateIsPast && (
                    <Alert>
                        <AlertTriangle />
                        <AlertDescription>
                            El cliente pidió la recolección para el{' '}
                            {new Date(`${requestedDate}T00:00:00`).toLocaleDateString('es-CO')}, una
                            fecha que ya pasó. Acuerda una nueva antes de confirmar.
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="wr-schedule-notification-email">
                        Correo de seguimiento (opcional)
                    </Label>
                    <Input
                        id="wr-schedule-notification-email"
                        type="email"
                        value={notificationEmail}
                        onChange={(e) => setNotificationEmail(e.target.value)}
                        placeholder="Recibe un aviso un día antes del servicio"
                    />
                </div>
                {availability && (
                    <div className="flex flex-col gap-2 rounded-md border p-3 text-sm">
                        <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Capacidad restante estimada</span>
                            <span className="font-medium">
                                {availability.maxCapacity === null
                                    ? 'Capacidad no configurada para este vehículo'
                                    : `${availability.remainingCapacity} / ${availability.maxCapacity}`}
                            </span>
                        </div>
                        {availability.existingServices.length > 0 && (
                            <div className="flex flex-col gap-1">
                                <span className="text-muted-foreground">Programación existente ese día</span>
                                {availability.existingServices.map((s) => (
                                    <div key={s.id} className="flex items-center justify-between">
                                        <span className="flex items-center gap-2">
                                            <Badge variant="outline">
                                                {s.source === 'AD_HOC' ? 'Exclusivo' : 'En ruta'}
                                            </Badge>
                                            {s.label}
                                        </span>
                                        <span>{s.estimatedLoad}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                        {!availability.hasCapacity && (
                            <Alert variant="destructive">
                                <AlertTriangle />
                                <AlertDescription>
                                    Sin capacidad disponible para esta fecha. Se sugiere reprogramar para
                                    otra fecha.
                                </AlertDescription>
                            </Alert>
                        )}
                        {timeConflict && (
                            <Alert variant="destructive">
                                <AlertTriangle />
                                <AlertDescription>
                                    Choque de horario: el vehículo ya tiene {timeConflict.label} de{' '}
                                    {timeConflict.pickupTime} a{' '}
                                    {addMinutesToTime(timeConflict.pickupTime, timeConflict.durationMinutes)}.
                                    Elige otra hora o vehículo.
                                </AlertDescription>
                            </Alert>
                        )}
                    </div>
                )}
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isValid || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Confirmar'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
