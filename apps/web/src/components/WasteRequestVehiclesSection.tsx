import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isWasteRequestInProgress, type WasteRequest, type WasteRequestService } from '@repo/shared';
import { AlertCircle, CalendarClock, Pencil, Plus, Truck, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { formatDateOnly } from '../lib/date-only';
import { cn } from '../lib/utils';
import { STATUS_BADGE_CLASS, STATUS_LABEL, schedulingKeys } from '../features/scheduling';
import { DisposalTripStatusBadge } from './disposal-trip-status-badge';
import { WasteRequestScheduleForm, type WasteRequestScheduleMode } from './forms/WasteRequestScheduleForm';
import { WasteRequestDeliveryRescheduleForm } from './forms/WasteRequestDeliveryRescheduleForm';
import { wasteRequestsQueryKey } from './forms/WasteRequestForm';
import { ResponsiveDialog, ResponsiveDialogContent } from './responsive-dialog';
import { Alert, AlertDescription } from './ui/alert';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';

function isChangeable(service: WasteRequestService): boolean {
    return (
        (service.status === 'PROGRAMADO' || service.status === 'CONFIRMADO') && service.disposalTripStatus === null
    );
}

export function WasteRequestVehiclesSection({
    wasteRequest,
    canManage,
}: {
    wasteRequest: WasteRequest;
    canManage: boolean;
}) {
    const [scheduleMode, setScheduleMode] = useState<WasteRequestScheduleMode | null>(null);
    const [deliveryTarget, setDeliveryTarget] = useState<WasteRequestService | null>(null);
    const [cancelTarget, setCancelTarget] = useState<WasteRequestService | null>(null);
    const editable = canManage && isWasteRequestInProgress(wasteRequest.status);
    const canAdd = editable && wasteRequest.requiresTransport;

    if (wasteRequest.services.length === 0 && !canAdd) return null;

    return (
        <section className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <CalendarClock className="size-3.5" />
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">
                        Vehículos ({wasteRequest.services.filter((service) => service.status !== 'CANCELADO').length})
                    </h3>
                </div>
                {canAdd && (
                    <Button size="sm" variant="outline" onClick={() => setScheduleMode({ kind: 'add' })}>
                        <Plus />
                        Agregar vehículo
                    </Button>
                )}
            </div>
            {wasteRequest.services.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aún no hay vehículos programados.</p>
            ) : (
                <ul className="flex flex-col divide-y divide-border">
                    {wasteRequest.services.map((service) => {
                        const cancelled = service.status === 'CANCELADO';
                        const changeable = editable && isChangeable(service);
                        return (
                            <li
                                key={service.id}
                                className={cn(
                                    'flex flex-wrap items-center justify-between gap-3 py-2 text-sm',
                                    cancelled && 'opacity-60',
                                )}
                            >
                                <div className="flex min-w-0 flex-col gap-0.5">
                                    <span className="flex items-center gap-2 font-medium text-foreground">
                                        <Truck className="size-3.5 text-muted-foreground" />
                                        Vehículo {service.requestSequence ?? '—'} ·{' '}
                                        <span className="font-mono">{service.vehiclePlate ?? '—'}</span>
                                    </span>
                                    <span className="text-muted-foreground">
                                        {formatDateOnly(service.serviceDate)}
                                        {service.pickupTime ? ` · ${service.pickupTime}` : ''} ·{' '}
                                        {service.driverName ?? 'Sin conductor'}
                                        {service.serviceNumber ? ` · ${service.serviceNumber}` : ''}
                                    </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="outline" className={STATUS_BADGE_CLASS[service.status]}>
                                        {STATUS_LABEL[service.status]}
                                    </Badge>
                                    {service.disposalTripStatus && (
                                        <DisposalTripStatusBadge status={service.disposalTripStatus} />
                                    )}
                                    {service.ticketNumber !== null && (
                                        <span className="text-xs text-muted-foreground">
                                            Tiquete N.º {service.ticketNumber}
                                        </span>
                                    )}
                                    {changeable && (
                                        <>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={() =>
                                                    wasteRequest.requiresTransport
                                                        ? setScheduleMode({ kind: 'reschedule', service })
                                                        : setDeliveryTarget(service)
                                                }
                                            >
                                                <Pencil />
                                                Reprogramar
                                            </Button>
                                            <Button size="sm" variant="ghost" onClick={() => setCancelTarget(service)}>
                                                <XCircle />
                                                Cancelar
                                            </Button>
                                        </>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}

            <ResponsiveDialog open={!!scheduleMode} onOpenChange={(open) => !open && setScheduleMode(null)}>
                <ResponsiveDialogContent>
                    {scheduleMode && (
                        <WasteRequestScheduleForm
                            wasteRequest={wasteRequest}
                            mode={scheduleMode}
                            onDone={() => setScheduleMode(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!deliveryTarget} onOpenChange={(open) => !open && setDeliveryTarget(null)}>
                <ResponsiveDialogContent>
                    {deliveryTarget && (
                        <WasteRequestDeliveryRescheduleForm
                            wasteRequest={wasteRequest}
                            service={deliveryTarget}
                            onDone={() => setDeliveryTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
                <ResponsiveDialogContent>
                    {cancelTarget && (
                        <CancelVehicleForm
                            wasteRequest={wasteRequest}
                            service={cancelTarget}
                            onDone={() => setCancelTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </section>
    );
}

function CancelVehicleForm({
    wasteRequest,
    service,
    onDone,
}: {
    wasteRequest: WasteRequest;
    service: WasteRequestService;
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    const [reason, setReason] = useState('');
    const remaining = wasteRequest.services.filter(
        (candidate) => candidate.status !== 'CANCELADO' && candidate.id !== service.id,
    ).length;

    const cancel = useMutation({
        mutationFn: () =>
            apiClient.post<WasteRequest>(`/api/waste-requests/${wasteRequest.id}/vehicles/${service.id}/cancel`, {
                reason: reason.trim(),
            }),
        onSuccess: async () => {
            toast.success(`Vehículo ${service.requestSequence ?? ''} cancelado.`);
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({ queryKey: ['waste-request', wasteRequest.id] });
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.routeSchedule() });
            onDone();
        },
    });

    return (
        <>
            <DialogHeader>
                <DialogTitle>Cancelar vehículo {service.requestSequence ?? ''}</DialogTitle>
                <DialogDescription>
                    {service.vehiclePlate ?? '—'} · {formatDateOnly(service.serviceDate)}
                    {service.pickupTime ? ` · ${service.pickupTime}` : ''}.{' '}
                    {remaining === 0
                        ? 'Es el último vehículo: la solicitud quedará pendiente de programación.'
                        : `Quedarán ${remaining} ${remaining === 1 ? 'vehículo' : 'vehículos'} en la solicitud.`}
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
                            {(cancel.error as ApiError).message ?? 'No se pudo cancelar el vehículo.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="cancel-vehicle-reason">Motivo</Label>
                    <Textarea
                        id="cancel-vehicle-reason"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        maxLength={500}
                        required
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone} disabled={cancel.isPending}>
                        Volver
                    </Button>
                    <Button type="submit" variant="destructive" disabled={!reason.trim() || cancel.isPending}>
                        {cancel.isPending ? 'Cancelando…' : 'Cancelar vehículo'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
