import { statusBadgeClass } from '@/lib/tone-colors';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    DELIVERY_WINDOW_OUTSIDE_LABEL,
    DELIVERY_WINDOW_STATUS_LABELS,
    isOrderInProgress,
    type ClientDeliveryWindow,
    type WasteRequest,
    type WasteRequestService,
} from '@repo/shared';
import { AlertCircle, CalendarClock, Pencil, Plus, Truck, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { formatDateOnly } from '../../../../lib/date-only';
import { useTicketNumberFormatter } from '../../../../lib/ticket-number';
import { cn } from '../../../../lib/utils';
import { STATUS_BADGE_CLASS, STATUS_LABEL, schedulingKeys } from '../../../tms/scheduling';
import { DisposalTripStatusBadge } from '../../../../components/disposal-trip-status-badge';
import { WasteRequestScheduleForm, type WasteRequestScheduleMode } from './WasteRequestScheduleForm';
import { WasteRequestDeliveryRescheduleForm } from './WasteRequestDeliveryRescheduleForm';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { DeliveryWindowCancelForm, DeliveryWindowEditForm } from './DeliveryWindowForm';
import { ResponsiveDialog, ResponsiveDialogContent } from '../../../../components/responsive-dialog';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';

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
    const formatTicket = useTicketNumberFormatter();
    const [scheduleMode, setScheduleMode] = useState<WasteRequestScheduleMode | null>(null);
    const [deliveryTarget, setDeliveryTarget] = useState<WasteRequestService | null>(null);
    const [cancelTarget, setCancelTarget] = useState<WasteRequestService | null>(null);
    const [windowEditTarget, setWindowEditTarget] = useState<ClientDeliveryWindow | null>(null);
    const [windowCancelTarget, setWindowCancelTarget] = useState<ClientDeliveryWindow | null>(null);
    const editable = canManage && isOrderInProgress(wasteRequest);
    const canAdd = editable && wasteRequest.requiresTransport;
    const windows = wasteRequest.deliveryWindows ?? [];
    const windowServiceIds = new Set(
        windows.flatMap((window) => window.entries.map((entry) => entry.scheduledServiceId)),
    );
    const services = wasteRequest.services.filter((service) => !windowServiceIds.has(service.id));

    if (services.length === 0 && windows.length === 0 && !canAdd) return null;

    return (
        <section className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <CalendarClock className="size-3.5" />
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">
                        Vehículos ({services.filter((service) => service.status !== 'CANCELADO').length})
                    </h3>
                </div>
                {canAdd && (
                    <Button size="sm" variant="outline" onClick={() => setScheduleMode({ kind: 'add' })}>
                        <Plus />
                        Agregar vehículo
                    </Button>
                )}
            </div>
            {windows.length > 0 && (
                <DeliveryWindowsList
                    windows={windows}
                    editable={editable}
                    onEdit={setWindowEditTarget}
                    onCancel={setWindowCancelTarget}
                />
            )}
            {services.length === 0 ? (
                windows.length === 0 && (
                    <p className="text-sm text-muted-foreground">Aún no hay vehículos programados.</p>
                )
            ) : (
                <ul className="flex flex-col divide-y divide-border">
                    {services.map((service) => {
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
                                            Tiquete N.º {formatTicket(service.ticketNumber)}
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

            <ResponsiveDialog open={!!windowEditTarget} onOpenChange={(open) => !open && setWindowEditTarget(null)}>
                <ResponsiveDialogContent>
                    {windowEditTarget && (
                        <DeliveryWindowEditForm
                            wasteRequest={wasteRequest}
                            window={windowEditTarget}
                            onDone={() => setWindowEditTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!windowCancelTarget} onOpenChange={(open) => !open && setWindowCancelTarget(null)}>
                <ResponsiveDialogContent>
                    {windowCancelTarget && (
                        <DeliveryWindowCancelForm
                            wasteRequest={wasteRequest}
                            window={windowCancelTarget}
                            onDone={() => setWindowCancelTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </section>
    );
}

function formatKg(value: number) {
    return `${value.toLocaleString('es-CO', { maximumFractionDigits: 2 })} kg`;
}

function DeliveryWindowsList({
    windows,
    editable,
    onEdit,
    onCancel,
}: {
    windows: ClientDeliveryWindow[];
    editable: boolean;
    onEdit: (window: ClientDeliveryWindow) => void;
    onCancel: (window: ClientDeliveryWindow) => void;
}) {
    const formatTicket = useTicketNumberFormatter();
    return (
        <div className="flex flex-col gap-2">
            <h4 className="text-sm font-medium text-foreground">Franjas de ingreso</h4>
            <ul className="flex flex-col gap-2">
                {windows.map((window) => {
                    const active = window.status === 'ACTIVA';
                    return (
                        <li
                            key={window.id}
                            className={cn(
                                'flex flex-col gap-2 rounded-lg border border-border bg-background p-3 text-sm',
                                !active && 'opacity-70',
                            )}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex min-w-0 flex-col gap-0.5">
                                    <span className="flex items-center gap-2 font-medium text-foreground">
                                        <Truck className="size-3.5 text-muted-foreground" />
                                        <span className="font-mono">{window.vehiclePlate}</span> · {window.driverName}
                                    </span>
                                    <span className="text-muted-foreground">
                                        Del {formatDateOnly(window.startDate)} al {formatDateOnly(window.endDate)} · de{' '}
                                        {window.startTime} a {window.endTime}
                                    </span>
                                    <span className="text-muted-foreground">
                                        {window.entries.length} {window.entries.length === 1 ? 'ingreso' : 'ingresos'} ·{' '}
                                        {formatKg(window.deliveredKg)} entregados
                                    </span>
                                    {window.closedReason && (
                                        <span className="text-xs text-muted-foreground">{window.closedReason}</span>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="outline" className={statusBadgeClass(active)}>
                                        {DELIVERY_WINDOW_STATUS_LABELS[window.status]}
                                    </Badge>
                                    {window.changeInReview && <Badge variant="outline">Cambio en revisión</Badge>}
                                    {editable && active && (
                                        <>
                                            <Button size="sm" variant="ghost" onClick={() => onEdit(window)}>
                                                <Pencil />
                                                Editar franja
                                            </Button>
                                            <Button size="sm" variant="ghost" onClick={() => onCancel(window)}>
                                                <XCircle />
                                                Cancelar franja
                                            </Button>
                                        </>
                                    )}
                                </div>
                            </div>
                            {window.entries.length > 0 && (
                                <ul className="flex flex-col divide-y divide-border border-t border-border">
                                    {window.entries.map((entry) => (
                                        <li
                                            key={entry.scheduledServiceId}
                                            className="flex flex-wrap items-center justify-between gap-2 py-1.5"
                                        >
                                            <span className="text-muted-foreground">
                                                {formatDateOnly(entry.serviceDate)}
                                                {entry.serviceNumber ? ` · ${entry.serviceNumber}` : ''}
                                                {entry.ticketNumber !== null ? ` · Tiquete N.º ${formatTicket(entry.ticketNumber)}` : ''}
                                            </span>
                                            <span className="flex items-center gap-2">
                                                {entry.outsideWindow && (
                                                    <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">
                                                        {DELIVERY_WINDOW_OUTSIDE_LABEL}
                                                    </Badge>
                                                )}
                                                <span className="font-medium text-foreground">
                                                    {entry.allocatedKg !== null ? formatKg(entry.allocatedKg) : 'Sin pesar'}
                                                </span>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </li>
                    );
                })}
            </ul>
        </div>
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
            apiClient.post<WasteRequest>(`/api/orders/${wasteRequest.id}/vehicles/${service.id}/cancel`, {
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
