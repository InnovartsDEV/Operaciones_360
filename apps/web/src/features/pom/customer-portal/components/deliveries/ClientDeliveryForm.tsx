import { newUuid } from "@/lib/uuid";
import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    CLIENT_DELIVERY_MAX_VEHICLES,
    deliveryProposalSentMessage,
    createClientDeliverySchema,
    type ClientDeliveryReference,
} from '@repo/shared';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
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
import { bogotaTodayIso, buildWasteLines, wastesPayload, type DeliveryWasteLine } from './delivery-helpers';
import { OnlineButton } from '@/components/OnlineButton';
import { useOrganizationName } from "../../../../../lib/organization-name";
import { usePortalTerms } from '../../lib/portal-terms';

type DeliveryVehicleRow = {
    key: string;
    date: string;
    time: string;
    vehicleId: string;
    driverId: string;
    lines: DeliveryWasteLine[];
};

function newRow(reference: ClientDeliveryReference | undefined, date = ''): DeliveryVehicleRow {
    return {
        key: newUuid(),
        date,
        time: '',
        vehicleId: '',
        driverId: '',
        lines: buildWasteLines(reference),
    };
}

export function ClientDeliveryForm({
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
    const reference = references.find((item) => item.wasteRequestId === referenceId);
    const [rows, setRows] = useState<DeliveryVehicleRow[]>(() =>
        [newRow(references.length === 1 ? references[0] : undefined)],
    );
    const [submitted, setSubmitted] = useState(false);

    const payload = useMemo(
        () => ({
            referenceWasteRequestId: referenceId,
            vehicles: rows.map((row) => ({
                date: row.date,
                time: row.time,
                vehicleId: row.vehicleId,
                driverId: row.driverId,
                wastes: wastesPayload(row.lines),
            })),
        }),
        [referenceId, rows],
    );
    const parsed = useMemo(() => createClientDeliverySchema.safeParse(payload), [payload]);
    const issues = parsed.success ? [] : parsed.error.issues;
    const errorAt = (...path: (string | number)[]) =>
        submitted
            ? issues.find((issue) => path.every((segment, index) => issue.path[index] === segment))?.message
            : undefined;

    const save = useMutation({
        mutationFn: () => apiClient.post(deliveriesBasePath(organizationId), payload),
        onSuccess: async () => {
            toast.success(deliveryProposalSentMessage(organizationName));
            await invalidateDeliveries(queryClient, organizationId);
            onDone();
        },
    });

    const updateRow = (key: string, patch: Partial<DeliveryVehicleRow>) =>
        setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

    function selectReference(value: string) {
        setReferenceId(value);
        const selected = references.find((item) => item.wasteRequestId === value);
        setRows((current) => current.map((row) => ({ ...row, lines: buildWasteLines(selected) })));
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
                <DialogTitle>Solicitar entrega</DialogTitle>
                <DialogDescription>
                    Solicita una entrega única de {terms.items} en planta, dentro de la vigencia de tu contrato. Puedes
                    enviar varios vehículos; {organizationName} revisará y confirmará la entrega completa.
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
                    error={errorAt('referenceWasteRequestId')}
                />
                <div className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto pr-1">
                    {rows.map((row, index) => {
                        const prefix = `client-delivery-${row.key}`;
                        return (
                            <fieldset key={row.key} className="grid gap-3 rounded-md border border-border p-3">
                                <legend className="flex w-full items-center justify-between gap-2 px-1 text-sm font-medium">
                                    <span>Vehículo {index + 1}</span>
                                    {rows.length > 1 && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="size-7"
                                            aria-label={`Quitar vehículo ${index + 1}`}
                                            onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
                                        >
                                            <Trash2 className="size-4" />
                                        </Button>
                                    )}
                                </legend>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="grid gap-2">
                                        <Label htmlFor={`${prefix}-date`}>
                                            Fecha<span className="text-destructive"> *</span>
                                        </Label>
                                        <DatePicker
                                            id={`${prefix}-date`}
                                            minDate={today}
                                            value={row.date}
                                            aria-invalid={!!errorAt('vehicles', index, 'date')}
                                            onChange={(value) => updateRow(row.key, { date: value ?? '' })}
                                        />
                                        {errorAt('vehicles', index, 'date') && (
                                            <p className="text-xs text-destructive">{errorAt('vehicles', index, 'date')}</p>
                                        )}
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor={`${prefix}-time`}>
                                            Hora<span className="text-destructive"> *</span>
                                        </Label>
                                        <TimePicker
                                            id={`${prefix}-time`}
                                            value={row.time}
                                            onChange={(value) => updateRow(row.key, { time: value })}
                                        />
                                        {errorAt('vehicles', index, 'time') && (
                                            <p className="text-xs text-destructive">{errorAt('vehicles', index, 'time')}</p>
                                        )}
                                    </div>
                                </div>
                                <DeliveryFleetFields
                                    organizationId={organizationId}
                                    vehicleId={row.vehicleId}
                                    driverId={row.driverId}
                                    onVehicleChange={(vehicleId) => updateRow(row.key, { vehicleId })}
                                    onDriverChange={(driverId) => updateRow(row.key, { driverId })}
                                    idPrefix={prefix}
                                    error={{
                                        vehicleId: errorAt('vehicles', index, 'vehicleId'),
                                        driverId: errorAt('vehicles', index, 'driverId'),
                                    }}
                                />
                                {reference && (
                                    <div className="grid gap-2">
                                        <Label>{terms.itemsTitle} que lleva</Label>
                                        <DeliveryWastesField
                                            reference={reference}
                                            lines={row.lines}
                                            units={units.data ?? []}
                                            onChange={(lines) => updateRow(row.key, { lines })}
                                            idPrefix={`${prefix}-waste`}
                                        />
                                        {errorAt('vehicles', index, 'wastes') && (
                                            <p className="text-xs text-destructive">
                                                {errorAt('vehicles', index, 'wastes')}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </fieldset>
                        );
                    })}
                </div>
                <Button
                    type="button"
                    variant="outline"
                    className="self-start"
                    disabled={rows.length >= CLIENT_DELIVERY_MAX_VEHICLES}
                    onClick={() => setRows((current) => [...current, newRow(reference, current[current.length - 1]?.date)])}
                >
                    <Plus />
                    Agregar vehículo
                </Button>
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
