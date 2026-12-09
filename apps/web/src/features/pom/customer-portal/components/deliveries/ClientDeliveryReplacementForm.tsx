import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    deliveryProposalSentMessage,
    WEEKDAY_CODES,
    createDeliveryReplacementSchema,
    type WeekdayCode,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '@/lib/api-client';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { TimePicker } from '@/components/ui/time-picker';
import { useOnlineStatus } from '../../../../../hooks/use-online-status';
import { useClientFleetDrivers, useClientFleetVehicles } from '../../../../../components/client-fleet/client-fleet-api';
import { deliveriesBasePath, invalidateDeliveries } from './client-deliveries-api';
import { DeliveryFleetFields } from './DeliveryFleetFields';
import { bogotaTodayIso, firstIssues } from './delivery-helpers';
import { OnlineButton } from '@/components/OnlineButton';
import { useOrganizationName } from '../../../../../lib/organization-name';

export type DeliveryReplacementTarget =
    | {
          type: 'service';
          id: string;
          label: string;
          date: string;
          time: string | null;
          vehicleId: string | null;
          driverId: string | null;
      }
    | {
          type: 'route';
          id: string;
          label: string;
          weekdays: WeekdayCode[];
          time: string | null;
          startDate: string | null;
          endDate: string | null;
          vehicleId: string | null;
          driverId: string | null;
          vehiclePlate: string | null;
          driverName: string | null;
      };

export function ClientDeliveryReplacementForm({
    organizationId,
    target,
    onDone,
}: {
    organizationId: string;
    target: DeliveryReplacementTarget;
    onDone: () => void;
}) {
    const organizationName = useOrganizationName();
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const today = bogotaTodayIso();
    const fleetPath = `/api/customer-portal/organizations/${organizationId}/fleet`;
    const vehicles = useClientFleetVehicles(fleetPath);
    const drivers = useClientFleetDrivers(fleetPath);
    const isRoute = target.type === 'route';

    const initialVehicleId =
        target.vehicleId ??
        (target.type === 'route'
            ? (vehicles.data?.find((vehicle) => vehicle.plate === target.vehiclePlate)?.id ?? '')
            : '');
    const initialDriverId =
        target.driverId ??
        (target.type === 'route'
            ? (drivers.data?.find((driver) => driver.name === target.driverName)?.id ?? '')
            : '');

    const [date, setDate] = useState(target.type === 'service' && target.date >= today ? target.date : '');
    const [time, setTime] = useState(target.time?.slice(0, 5) ?? '');
    const [weekdays, setWeekdays] = useState<WeekdayCode[]>(target.type === 'route' ? target.weekdays : []);
    const [startDate, setStartDate] = useState(
        target.type === 'route' && target.startDate ? (target.startDate > today ? target.startDate : today) : '',
    );
    const [endDate, setEndDate] = useState(target.type === 'route' ? (target.endDate ?? '') : '');
    const [vehicleChoice, setVehicleChoice] = useState<string | null>(null);
    const [driverChoice, setDriverChoice] = useState<string | null>(null);
    const [observations, setObservations] = useState('');
    const [submitted, setSubmitted] = useState(false);

    const vehicleId = vehicleChoice ?? initialVehicleId;
    const driverId = driverChoice ?? initialDriverId;

    const payload = useMemo(
        () =>
            target.type === 'service'
                ? {
                      replacesScheduledServiceId: target.id,
                      vehicleId,
                      driverId,
                      date,
                      time,
                      observations: observations.trim() || null,
                  }
                : {
                      replacesFixedRouteId: target.id,
                      vehicleId,
                      driverId,
                      time,
                      weekdays,
                      startDate,
                      endDate,
                      observations: observations.trim() || null,
                  },
        [target, vehicleId, driverId, date, time, weekdays, startDate, endDate, observations],
    );
    const parsed = useMemo(() => createDeliveryReplacementSchema.safeParse(payload), [payload]);
    const errors = parsed.success ? {} : firstIssues(parsed.error.issues);
    const showError = (field: string) => (submitted ? errors[field] : undefined);

    const save = useMutation({
        mutationFn: () => apiClient.post(`${deliveriesBasePath(organizationId)}/proposals/replacements`, payload),
        onSuccess: async () => {
            toast.success(deliveryProposalSentMessage(organizationName));
            await invalidateDeliveries(queryClient, organizationId);
            onDone();
        },
        onError: () => invalidateDeliveries(queryClient, organizationId),
    });

    function toggleWeekday(day: WeekdayCode) {
        setWeekdays((current) => (current.includes(day) ? current.filter((item) => item !== day) : [...current, day]));
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setSubmitted(true);
        if (!parsed.success) {
            toast.error('Existen campos requeridos sin diligenciar o inválidos.');
            return;
        }
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Solicitar cambio</DialogTitle>
                <DialogDescription>
                    {target.label}. Lo programado sigue vigente hasta que {organizationName} apruebe el cambio.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo enviar el cambio.'}
                        </AlertDescription>
                    </Alert>
                )}
                {isRoute && (
                    <div className="grid gap-2">
                        <Label>
                            Días<span className="text-destructive"> *</span>
                        </Label>
                        <div className="flex flex-wrap gap-2">
                            {WEEKDAY_CODES.map((day) => (
                                <Button
                                    key={day}
                                    type="button"
                                    size="sm"
                                    variant={weekdays.includes(day) ? 'default' : 'outline'}
                                    aria-pressed={weekdays.includes(day)}
                                    className="min-w-12"
                                    onClick={() => toggleWeekday(day)}
                                >
                                    {day}
                                </Button>
                            ))}
                        </div>
                        {showError('weekdays') && <p className="text-xs text-destructive">{errors.weekdays}</p>}
                    </div>
                )}
                <div className={isRoute ? 'grid gap-4 sm:grid-cols-3' : 'grid gap-4 sm:grid-cols-2'}>
                    {!isRoute && (
                        <div className="grid gap-2">
                            <Label htmlFor="delivery-change-date">
                                Fecha<span className="text-destructive"> *</span>
                            </Label>
                            <DatePicker
                                id="delivery-change-date"
                                minDate={today}
                                value={date}
                                aria-invalid={!!showError('date')}
                                onChange={(value) => setDate(value ?? '')}
                            />
                            {showError('date') && <p className="text-xs text-destructive">{errors.date}</p>}
                        </div>
                    )}
                    <div className="grid gap-2">
                        <Label htmlFor="delivery-change-time">
                            Hora<span className="text-destructive"> *</span>
                        </Label>
                        <TimePicker id="delivery-change-time" value={time} onChange={setTime} />
                        {showError('time') && <p className="text-xs text-destructive">{errors.time}</p>}
                    </div>
                    {isRoute && (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="delivery-change-start">
                                    Desde<span className="text-destructive"> *</span>
                                </Label>
                                <DatePicker
                                    id="delivery-change-start"
                                    minDate={today}
                                    value={startDate}
                                    onChange={(value) => setStartDate(value ?? '')}
                                />
                                {showError('startDate') && (
                                    <p className="text-xs text-destructive">{errors.startDate}</p>
                                )}
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="delivery-change-end">
                                    Hasta<span className="text-destructive"> *</span>
                                </Label>
                                <DatePicker
                                    id="delivery-change-end"
                                    minDate={startDate || today}
                                    value={endDate}
                                    onChange={(value) => setEndDate(value ?? '')}
                                />
                                {showError('endDate') && <p className="text-xs text-destructive">{errors.endDate}</p>}
                            </div>
                        </>
                    )}
                </div>
                <DeliveryFleetFields
                    organizationId={organizationId}
                    vehicleId={vehicleId}
                    driverId={driverId}
                    onVehicleChange={setVehicleChoice}
                    onDriverChange={setDriverChoice}
                    idPrefix="delivery-change"
                    error={{ vehicleId: showError('vehicleId'), driverId: showError('driverId') }}
                />
                <div className="grid gap-2">
                    <Label htmlFor="delivery-change-observations">Observaciones (opcional)</Label>
                    <Textarea
                        id="delivery-change-observations"
                        value={observations}
                        maxLength={1000}
                        onChange={(event) => setObservations(event.target.value)}
                    />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <OnlineButton type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Enviando…' : 'Enviar a aprobación'}
                    </OnlineButton>
                </div>
            </form>
        </>
    );
}
