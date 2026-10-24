import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    DELIVERY_PROPOSAL_SENT_MESSAGE,
    createClientDeliverySchema,
    type ClientDeliveryReference,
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
import { useOnlineStatus } from '../../hooks/use-online-status';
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

export function ClientDeliveryForm({
    organizationId,
    references,
    onDone,
}: {
    organizationId: string;
    references: ClientDeliveryReference[];
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const units = useDeliveryUnits(organizationId);
    const today = bogotaTodayIso();
    const [referenceId, setReferenceId] = useState(references.length === 1 ? references[0].wasteRequestId : '');
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [vehicleId, setVehicleId] = useState('');
    const [driverId, setDriverId] = useState('');
    const [lines, setLines] = useState<DeliveryWasteLine[]>(() =>
        buildWasteLines(references.length === 1 ? references[0] : undefined),
    );
    const [submitted, setSubmitted] = useState(false);

    const reference = references.find((item) => item.wasteRequestId === referenceId);
    const payload = useMemo(
        () => ({
            referenceWasteRequestId: referenceId,
            date,
            time,
            vehicleId,
            driverId,
            wastes: wastesPayload(lines),
        }),
        [referenceId, date, time, vehicleId, driverId, lines],
    );
    const parsed = useMemo(() => createClientDeliverySchema.safeParse(payload), [payload]);
    const errors = parsed.success ? {} : firstIssues(parsed.error.issues);
    const showError = (field: string) => (submitted ? errors[field] : undefined);

    const save = useMutation({
        mutationFn: () => apiClient.post(deliveriesBasePath(organizationId), payload),
        onSuccess: async () => {
            toast.success(DELIVERY_PROPOSAL_SENT_MESSAGE);
            await invalidateDeliveries(queryClient, organizationId);
            onDone();
        },
    });

    function selectReference(value: string) {
        setReferenceId(value);
        setLines(buildWasteLines(references.find((item) => item.wasteRequestId === value)));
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
                <DialogTitle>Programar entrega</DialogTitle>
                <DialogDescription>
                    Propón una entrega adicional de residuos en planta, dentro de la vigencia de tu contrato. Bioger la revisará y confirmará.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo enviar la entrega.'}
                        </AlertDescription>
                    </Alert>
                )}
                <ReferenceSelect
                    references={references}
                    value={referenceId}
                    onChange={selectReference}
                    idPrefix="client-delivery"
                    error={showError('referenceWasteRequestId')}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                        <Label htmlFor="client-delivery-date">
                            Fecha<span className="text-destructive"> *</span>
                        </Label>
                        <DatePicker
                            id="client-delivery-date"
                            minDate={today}
                            value={date}
                            aria-invalid={!!showError('date')}
                            onChange={(value) => setDate(value ?? '')}
                        />
                        {showError('date') && <p className="text-xs text-destructive">{errors.date}</p>}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="client-delivery-time">
                            Hora<span className="text-destructive"> *</span>
                        </Label>
                        <TimePicker id="client-delivery-time" value={time} onChange={setTime} />
                        {showError('time') && <p className="text-xs text-destructive">{errors.time}</p>}
                    </div>
                </div>
                <DeliveryFleetFields
                    organizationId={organizationId}
                    vehicleId={vehicleId}
                    driverId={driverId}
                    onVehicleChange={setVehicleId}
                    onDriverChange={setDriverId}
                    idPrefix="client-delivery"
                    error={{ vehicleId: showError('vehicleId'), driverId: showError('driverId') }}
                />
                {reference && (
                    <div className="grid gap-2">
                        <Label>Residuos a entregar</Label>
                        <DeliveryWastesField
                            reference={reference}
                            lines={lines}
                            units={units.data ?? []}
                            onChange={setLines}
                            idPrefix="client-delivery-waste"
                        />
                        {showError('wastes') && <p className="text-xs text-destructive">{errors.wastes}</p>}
                    </div>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Enviando…' : 'Enviar a aprobación'}
                    </Button>
                </div>
            </form>
        </>
    );
}
