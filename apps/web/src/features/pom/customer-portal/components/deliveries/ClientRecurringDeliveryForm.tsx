import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    deliveryProposalSentMessage,
    WEEKDAY_CODES,
    createClientRecurringDeliverySchema,
    type ClientDeliveryReference,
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
import { TimePicker } from '@/components/ui/time-picker';
import { useOnlineStatus } from '../../../../../hooks/use-online-status';
import { deliveriesBasePath, invalidateDeliveries, useDeliveryUnits } from './client-deliveries-api';
import { DeliveryFleetFields, ReferenceSelect } from './DeliveryFleetFields';
import { DeliveryWastesField } from './DeliveryWastesField';
import {
    bogotaTodayIso,
    buildWasteLines,
    firstIssues,
    wastesPayload,
    type DeliveryWasteLine,
} from './delivery-helpers';
import { OnlineButton } from '@/components/OnlineButton';
import { useOrganizationName } from '../../../../../lib/organization-name';
import { usePortalTerms } from '../../lib/portal-terms';

export function ClientRecurringDeliveryForm({
    organizationId,
    references,
    onDone,
}: {
    organizationId: string;
    references: ClientDeliveryReference[];
    onDone: () => void;
}) {
    const terms = usePortalTerms();
    const organizationName = useOrganizationName();
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const units = useDeliveryUnits(organizationId);
    const today = bogotaTodayIso();
    const [referenceId, setReferenceId] = useState(references.length === 1 ? references[0].wasteRequestId : '');
    const [weekdays, setWeekdays] = useState<WeekdayCode[]>([]);
    const [time, setTime] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [vehicleId, setVehicleId] = useState('');
    const [driverId, setDriverId] = useState('');
    const [lines, setLines] = useState<DeliveryWasteLine[]>(() =>
        buildWasteLines(references.length === 1 ? references[0] : undefined),
    );
    const [submitted, setSubmitted] = useState(false);

    const reference = references.find((item) => item.wasteRequestId === referenceId);
    const minStart =
        reference?.contractStartDate && reference.contractStartDate > today ? reference.contractStartDate : today;
    const payload = useMemo(
        () => ({
            referenceWasteRequestId: referenceId,
            weekdays,
            time,
            startDate,
            endDate,
            vehicleId,
            driverId,
            wastes: wastesPayload(lines),
        }),
        [referenceId, weekdays, time, startDate, endDate, vehicleId, driverId, lines],
    );
    const parsed = useMemo(() => createClientRecurringDeliverySchema.safeParse(payload), [payload]);
    const errors = parsed.success ? {} : firstIssues(parsed.error.issues);
    const showError = (field: string) => (submitted ? errors[field] : undefined);

    const save = useMutation({
        mutationFn: () => apiClient.post(`${deliveriesBasePath(organizationId)}/recurring`, payload),
        onSuccess: async () => {
            toast.success(deliveryProposalSentMessage(organizationName));
            await invalidateDeliveries(queryClient, organizationId);
            onDone();
        },
    });

    function selectReference(value: string) {
        setReferenceId(value);
        setLines(buildWasteLines(references.find((item) => item.wasteRequestId === value)));
    }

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
                <DialogTitle>Solicitar entregas recurrentes</DialogTitle>
                <DialogDescription>
                    Indica los días y la hora en que llevarás {terms.items} a planta durante la vigencia de tu contrato. {organizationName} revisará la solicitud y la confirmará.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudieron enviar las entregas.'}
                        </AlertDescription>
                    </Alert>
                )}
                <ReferenceSelect
                    references={references}
                    value={referenceId}
                    onChange={selectReference}
                    idPrefix="client-recurring"
                    error={showError('referenceWasteRequestId')}
                />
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
                <div className="grid gap-4 sm:grid-cols-3">
                    <div className="grid gap-2">
                        <Label htmlFor="client-recurring-time">
                            Hora<span className="text-destructive"> *</span>
                        </Label>
                        <TimePicker id="client-recurring-time" value={time} onChange={setTime} />
                        {showError('time') && <p className="text-xs text-destructive">{errors.time}</p>}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="client-recurring-start">
                            Desde<span className="text-destructive"> *</span>
                        </Label>
                        <DatePicker
                            id="client-recurring-start"
                            minDate={minStart}
                            value={startDate}
                            onChange={(value) => setStartDate(value ?? '')}
                        />
                        {showError('startDate') && <p className="text-xs text-destructive">{errors.startDate}</p>}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="client-recurring-end">
                            Hasta<span className="text-destructive"> *</span>
                        </Label>
                        <DatePicker
                            id="client-recurring-end"
                            minDate={startDate || minStart}
                            value={endDate}
                            onChange={(value) => setEndDate(value ?? '')}
                        />
                        {showError('endDate') && <p className="text-xs text-destructive">{errors.endDate}</p>}
                    </div>
                </div>
                {reference?.contractStartDate && reference.contractEndDate && (
                    <p className="text-xs text-muted-foreground">
                        Vigencia del contrato: {reference.contractStartDate} a {reference.contractEndDate}.
                    </p>
                )}
                <DeliveryFleetFields
                    organizationId={organizationId}
                    vehicleId={vehicleId}
                    driverId={driverId}
                    onVehicleChange={setVehicleId}
                    onDriverChange={setDriverId}
                    idPrefix="client-recurring"
                    error={{ vehicleId: showError('vehicleId'), driverId: showError('driverId') }}
                />
                {reference && (
                    <div className="grid gap-2">
                        <Label>{terms.itemsTitle} por entrega</Label>
                        <DeliveryWastesField
                            reference={reference}
                            lines={lines}
                            units={units.data ?? []}
                            onChange={setLines}
                            idPrefix="client-recurring-waste"
                        />
                        {showError('wastes') && <p className="text-xs text-destructive">{errors.wastes}</p>}
                    </div>
                )}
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
