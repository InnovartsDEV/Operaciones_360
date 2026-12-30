import { statusBadgeClass } from '@/lib/tone-colors';
import { useState } from 'react';
import {
    DELIVERY_WINDOW_OUTSIDE_LABEL,
    DELIVERY_WINDOW_STATUS_LABELS,
    type ClientDeliveryWindow,
    type WasteRequest,
} from '@repo/shared';
import { ChevronDown, Pencil, Plus, Truck } from 'lucide-react';
import { formatDateOnly } from '../../../../lib/date-only';
import { usePortalTicketNumberFormatter } from '../../../../lib/ticket-number';
import { formatWeightKg } from '../../../../lib/weighing';
import { cn } from '../../../../lib/utils';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../../../components/ui/collapsible';
import { ResponsiveDialog, ResponsiveDialogContent } from '../../../../components/responsive-dialog';
import { PortalDeliveryWindowChangeForm } from './PortalDeliveryWindowChangeForm';

function WindowEntries({ window, organizationId }: { window: ClientDeliveryWindow; organizationId: string }) {
    const [open, setOpen] = useState(false);
    const formatTicket = usePortalTicketNumberFormatter(organizationId);
    if (window.entries.length === 0) return null;
    return (
        <Collapsible open={open} onOpenChange={setOpen}>
            <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="-ml-2 h-7 px-2 text-xs">
                    {open ? 'Ocultar ingresos' : 'Ver ingresos'}
                    <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
                </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
                <ul className="mt-1 flex flex-col divide-y divide-border border-t border-border">
                    {window.entries.map((entry) => (
                        <li
                            key={entry.scheduledServiceId}
                            className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm"
                        >
                            <span className="text-muted-foreground">
                                {formatDateOnly(entry.serviceDate)}
                                {entry.ticketNumber !== null ? ` · Tiquete N.º ${formatTicket(entry.ticketNumber)}` : ''}
                            </span>
                            <span className="flex items-center gap-2">
                                {entry.outsideWindow && <Badge variant="outline">{DELIVERY_WINDOW_OUTSIDE_LABEL}</Badge>}
                                <span className="font-medium text-foreground">
                                    {entry.allocatedKg !== null ? formatWeightKg(entry.allocatedKg) : 'Pendiente de pesaje'}
                                </span>
                            </span>
                        </li>
                    ))}
                </ul>
            </CollapsibleContent>
        </Collapsible>
    );
}

export function PortalDeliveryWindowsCard({
    wasteRequest,
    requestedKg,
    onAddVehicle,
}: {
    wasteRequest: WasteRequest;
    requestedKg: number | null;
    onAddVehicle: () => void;
}) {
    const [changeTarget, setChangeTarget] = useState<ClientDeliveryWindow | null>(null);
    const windows = wasteRequest.deliveryWindows ?? [];
    if (windows.length === 0) return null;

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground">Franjas de ingreso</span>
                {wasteRequest.canAddDeliveryVehicle && (
                    <Button size="sm" variant="outline" onClick={onAddVehicle}>
                        <Plus />
                        Agregar vehículo
                    </Button>
                )}
            </div>
            <ul className="flex flex-col gap-2">
                {windows.map((window) => {
                    const active = window.status === 'ACTIVA';
                    return (
                        <li
                            key={window.id}
                            className={cn(
                                'flex flex-col gap-1 rounded-lg border border-border p-3 text-sm',
                                !active && 'opacity-70',
                            )}
                        >
                            <div className="flex flex-wrap items-start justify-between gap-2">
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
                                        {formatWeightKg(window.deliveredKg)}
                                        {requestedKg !== null ? ` de ${formatWeightKg(requestedKg)}` : ''} entregados
                                    </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="outline" className={statusBadgeClass(active)}>
                                        {DELIVERY_WINDOW_STATUS_LABELS[window.status]}
                                    </Badge>
                                    {window.changeInReview && <Badge variant="outline">Cambio en revisión</Badge>}
                                    {active && !window.changeInReview && (
                                        <Button size="sm" variant="ghost" onClick={() => setChangeTarget(window)}>
                                            <Pencil />
                                            Solicitar cambio
                                        </Button>
                                    )}
                                </div>
                            </div>
                            <WindowEntries window={window} organizationId={wasteRequest.organizationId} />
                        </li>
                    );
                })}
            </ul>
            <ResponsiveDialog open={!!changeTarget} onOpenChange={(open) => !open && setChangeTarget(null)}>
                <ResponsiveDialogContent>
                    {changeTarget && (
                        <PortalDeliveryWindowChangeForm
                            wasteRequest={wasteRequest}
                            window={changeTarget}
                            onDone={() => setChangeTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </div>
    );
}
