import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    Driver,
    ScheduleWasteRequest,
    VehicleAvailability,
    VehicleAvailabilitySummary,
    WasteRequest,
    WasteRequestCarteraStatus,
} from '@repo/shared';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { cn } from '../../lib/utils';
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
import { DatePicker } from '../ui/date-picker';
import { TimePicker } from '../ui/time-picker';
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
import { capacityHint, formatLoad, servicesCountLabel } from './waste-request-schedule/capacity';
import { VehicleAvailabilityPanel } from './waste-request-schedule/VehicleAvailabilityPanel';

const STEP_TITLES = ['Fecha y vehículo', 'Conductor y confirmación'] as const;

function toISODate(value: string): string {
    return value.slice(0, 10);
}

function todayISODate(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatDay(value: string): string {
    return new Date(`${value}T00:00:00`).toLocaleDateString('es-CO', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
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
    const [step, setStep] = useState<0 | 1>(0);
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

    const timeParam = pickupTime ? `&pickupTime=${pickupTime}` : '';

    const vehiclesAvailabilityQuery = useQuery({
        queryKey: ['waste-request-vehicles-availability', wasteRequest.id, pickupDate, pickupTime],
        queryFn: () =>
            apiClient.get<VehicleAvailabilitySummary[]>(
                `/api/waste-requests/${wasteRequest.id}/vehicles-availability?date=${pickupDate}${timeParam}`,
            ),
        enabled: !!pickupDate,
    });
    const summaryByVehicle = new Map(
        (vehiclesAvailabilityQuery.data ?? []).map((summary) => [summary.vehicleId, summary]),
    );

    const availabilityQuery = useQuery({
        queryKey: [
            'waste-request-availability',
            wasteRequest.id,
            vehicleId,
            pickupDate,
            pickupTime,
        ],
        queryFn: () =>
            apiClient.get<VehicleAvailability>(
                `/api/waste-requests/${wasteRequest.id}/vehicle-availability?vehicleId=${vehicleId}&date=${pickupDate}${timeParam}`,
            ),
        enabled: !!vehicleId && !!pickupDate,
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
            toast.warning('Cliente con cartera pendiente en Siesa.');
        }
    }, [carteraQuery.data?.hasOverdue]);

    const loadSummary =
        (vehicleId ? summaryByVehicle.get(vehicleId) : undefined) ??
        vehiclesAvailabilityQuery.data?.find((summary) => summary.maxCapacityUnit !== null) ??
        vehiclesAvailabilityQuery.data?.[0];

    const sortedVehicles = [...(activeVehicles ?? [])].sort((a, b) => {
        const aBlocked = summaryByVehicle.get(a.id)?.hasCapacity === false ? 1 : 0;
        const bBlocked = summaryByVehicle.get(b.id)?.hasCapacity === false ? 1 : 0;
        return aBlocked - bBlocked;
    });
    const selectedVehicle = activeVehicles?.find((v) => v.id === vehicleId);

    const stepOneValid =
        !!pickupDate &&
        !!pickupTime &&
        !!vehicleId &&
        !!availability &&
        !availabilityQuery.isFetching &&
        availability.hasCapacity &&
        !timeConflict;
    const stepTwoValid = stepOneValid && !!driverName.trim();

    const save = useMutation({
        mutationFn: () => {
            const body: ScheduleWasteRequest = {
                vehicleId,
                driverId: driverId || undefined,
                driverName: driverName.trim(),
                pickupDate,
                pickupTime,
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
        if (step === 0) {
            if (stepOneValid) setStep(1);
            return;
        }
        if (!stepTwoValid) return;
        save.mutate();
    }

    const vehiclePlaceholder = !pickupDate
        ? 'Elige primero la fecha'
        : vehiclesAvailabilityQuery.isPending
          ? 'Consultando cupo de los vehículos…'
          : 'Selecciona un vehículo';

    return (
        <>
            <DialogHeader>
                <DialogTitle>Programar recolección</DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio} · Paso {step + 1} de 2 · {STEP_TITLES[step]}
                </DialogDescription>
                <ol className="mt-1 grid grid-cols-2 gap-2" aria-label="Pasos">
                    {STEP_TITLES.map((title, index) => (
                        <li
                            key={title}
                            aria-current={index === step ? 'step' : undefined}
                            className={cn(
                                'flex items-center gap-2 border-t-2 pt-1.5 text-xs',
                                index <= step
                                    ? 'border-primary font-medium text-foreground'
                                    : 'border-border text-muted-foreground',
                            )}
                        >
                            <span>{index + 1}.</span>
                            <span className="truncate">{title}</span>
                        </li>
                    ))}
                </ol>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {carteraHasOverdue && (
                    <Alert className="border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                        <AlertTriangle />
                        <AlertDescription className="text-amber-900 dark:text-amber-200">
                            Cliente con cartera pendiente en Siesa. Puedes programar el servicio, pero
                            revisa la situación antes de confirmar.
                        </AlertDescription>
                    </Alert>
                )}

                {step === 0 ? (
                    <>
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
                        <div className="flex items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-sm">
                            <span className="text-muted-foreground">Carga de esta solicitud</span>
                            <span className="font-medium">
                                {loadSummary
                                    ? formatLoad(loadSummary.estimatedNewLoad, loadSummary.maxCapacityUnit)
                                    : pickupDate
                                      ? 'Calculando…'
                                      : 'Elige la fecha para calcularla'}
                            </span>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="wr-schedule-date">Fecha</Label>
                                <DatePicker
                                    id="wr-schedule-date"
                                    minDate={today}
                                    value={pickupDate}
                                    onChange={(value) => setPickupDate(value ?? '')}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="wr-schedule-time">Hora</Label>
                                <TimePicker id="wr-schedule-time" value={pickupTime} onChange={setPickupTime} />
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="wr-schedule-vehicle">Vehículo</Label>
                            <Select
                                value={vehicleId || undefined}
                                onValueChange={handleVehicleChange}
                                disabled={!pickupDate}
                            >
                                <SelectTrigger id="wr-schedule-vehicle" className="w-full">
                                    <SelectValue placeholder={vehiclePlaceholder} />
                                </SelectTrigger>
                                <SelectContent>
                                    {sortedVehicles.map((v) => {
                                        const summary = summaryByVehicle.get(v.id);
                                        const hint = summary ? capacityHint(summary) : null;
                                        return (
                                            <SelectItem
                                                key={v.id}
                                                value={v.id}
                                                disabled={summary?.hasCapacity === false && v.id !== vehicleId}
                                            >
                                                <span className="flex w-full items-center justify-between gap-3">
                                                    <span className="truncate">
                                                        {v.plate}
                                                        {v.name ? ` — ${v.name}` : ''}
                                                    </span>
                                                    {summary && hint && (
                                                        <span className="flex shrink-0 items-center gap-1.5 text-xs">
                                                            <span
                                                                className={cn(
                                                                    hint.tone === 'danger' && 'font-medium text-destructive',
                                                                    hint.tone === 'ok' &&
                                                                        'font-medium text-emerald-700 dark:text-emerald-400',
                                                                    hint.tone === 'muted' && 'text-muted-foreground',
                                                                )}
                                                            >
                                                                {hint.text}
                                                            </span>
                                                            <span className="text-muted-foreground">
                                                                · {servicesCountLabel(summary.servicesCount)}
                                                            </span>
                                                        </span>
                                                    )}
                                                </span>
                                            </SelectItem>
                                        );
                                    })}
                                </SelectContent>
                            </Select>
                            {vehiclesAvailabilityQuery.isError && (
                                <p className="text-xs text-destructive">
                                    No se pudo consultar el cupo de los vehículos.
                                </p>
                            )}
                        </div>
                        {vehicleId && pickupDate && (
                            <VehicleAvailabilityPanel
                                availability={availability}
                                loading={availabilityQuery.isFetching}
                            />
                        )}
                        {vehicleId && !pickupTime && (
                            <p className="text-xs text-muted-foreground">
                                Elige la hora para validar choques de horario.
                            </p>
                        )}
                    </>
                ) : (
                    <>
                        {save.error && (
                            <Alert variant="destructive">
                                <AlertCircle />
                                <AlertDescription>
                                    {(save.error as ApiError).message ?? 'No se pudo confirmar la programación.'}
                                </AlertDescription>
                            </Alert>
                        )}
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
                                        assignedDrivers.length === 0
                                            ? 'Este vehículo no tiene conductor asignado'
                                            : undefined
                                    }
                                    required
                                />
                            )}
                        </div>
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
                        <section
                            aria-label="Resumen de la programación"
                            className="rounded-md border border-border p-3 text-sm"
                        >
                            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                                <dt className="text-muted-foreground">Folio</dt>
                                <dd className="font-medium">{wasteRequest.folio}</dd>
                                <dt className="text-muted-foreground">Solicitante</dt>
                                <dd className="min-w-0 truncate font-medium">{wasteRequest.requesterName}</dd>
                                <dt className="text-muted-foreground">Fecha</dt>
                                <dd className="font-medium first-letter:uppercase">
                                    {pickupDate ? formatDay(pickupDate) : '—'} · {pickupTime}
                                </dd>
                                <dt className="text-muted-foreground">Vehículo</dt>
                                <dd className="font-medium">
                                    <span className="font-mono">{selectedVehicle?.plate ?? '—'}</span>
                                    {selectedVehicle?.name ? ` — ${selectedVehicle.name}` : ''}
                                </dd>
                                {availability && (
                                    <>
                                        <dt className="text-muted-foreground">Carga</dt>
                                        <dd className="font-medium">
                                            {formatLoad(availability.estimatedNewLoad, availability.maxCapacityUnit)}
                                        </dd>
                                        <dt className="text-muted-foreground">Cupo después</dt>
                                        <dd className="font-medium">
                                            {availability.maxCapacity === null
                                                ? 'Capacidad no configurada'
                                                : formatLoad(
                                                      availability.maxCapacity -
                                                          availability.scheduledLoad -
                                                          availability.estimatedNewLoad,
                                                      availability.maxCapacityUnit,
                                                  )}
                                        </dd>
                                    </>
                                )}
                            </dl>
                        </section>
                    </>
                )}

                <DialogFooter>
                    {step === 0 ? (
                        <>
                            <Button type="button" variant="ghost" onClick={onDone}>
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={!stepOneValid}>
                                Siguiente
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button type="button" variant="ghost" onClick={() => setStep(0)}>
                                Atrás
                            </Button>
                            <Button type="submit" disabled={save.isPending || !stepTwoValid || !isOnline}>
                                {save.isPending ? 'Guardando…' : 'Confirmar'}
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </form>
        </>
    );
}
