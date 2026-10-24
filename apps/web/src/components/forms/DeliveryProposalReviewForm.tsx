import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    WEEKDAY_CODES,
    type ApproveDeliveryProposal,
    type ClientFleet,
    type DeliveryProposalDetail,
    type WeekdayCode,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { formatDateOnly, todayInBogota } from '../../lib/date-only';
import {
    deliveryProposalDetailQueryKey,
    deliveryProposalsQueryKey,
    formatProposedAt,
} from '../../lib/delivery-proposal-review';
import { usePermissions } from '../../lib/permissions';
import { useOnlineStatus } from '../../hooks/use-online-status';
import { wasteRequestsQueryKey } from './WasteRequestForm';
import { DeliveryProposalKindLabel, DeliveryProposalStatusBadge } from '../delivery-proposal-badges';
import { Alert, AlertDescription } from '../ui/alert';
import { Button } from '../ui/button';
import { DatePicker } from '../ui/date-picker';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Skeleton } from '../ui/skeleton';
import { Textarea } from '../ui/textarea';
import { TimePicker } from '../ui/time-picker';

type CompareRow = { label: string; values: string[]; span?: boolean };

function sameDays(a: readonly WeekdayCode[], b: readonly WeekdayCode[]) {
    return a.length === b.length && a.every((day) => b.includes(day));
}

function dateLabel(value: string | null | undefined) {
    return value ? formatDateOnly(value) : '—';
}

function periodLabel(from: string | null | undefined, to: string | null | undefined) {
    return from && to ? `${formatDateOnly(from)} – ${formatDateOnly(to)}` : '—';
}

function buildCompareColumns(proposal: DeliveryProposalDetail) {
    const trip = proposal.trips[0];
    const recurring = proposal.kind === 'ENTREGA_RECURRENTE';
    const showApproved = proposal.status === 'APROBADA' && proposal.reviewAdjusted;
    const titles: string[] = [];
    const columns: Record<string, string>[] = [];

    if (proposal.isReplacement && proposal.current) {
        titles.push('Actual');
        columns.push({
            fecha: dateLabel(proposal.current.date),
            hora: proposal.current.time ?? '—',
            vehiculo: proposal.current.vehiclePlate ?? '—',
            conductor: proposal.current.driverName ?? '—',
            dias: proposal.current.weekdays.length > 0 ? proposal.current.weekdays.join(', ') : '—',
            vigencia: periodLabel(proposal.current.startDate, proposal.current.endDate),
        });
    }

    titles.push('Propuesto');
    columns.push({
        fecha: dateLabel(trip?.proposedDate),
        hora: trip?.proposedTime ?? '—',
        vehiculo: trip?.proposedVehiclePlate || '—',
        conductor: trip?.proposedDriverName ?? '—',
        dias: proposal.recurringWeekdays.length > 0 ? proposal.recurringWeekdays.join(', ') : '—',
        vigencia: periodLabel(proposal.recurringFrom, proposal.recurringTo),
    });

    if (showApproved) {
        titles.push('Aprobado');
        columns.push({
            fecha: dateLabel(trip?.date),
            hora: trip?.time ?? '—',
            vehiculo: trip?.vehiclePlate || '—',
            conductor: trip?.driverName ?? '—',
            dias: proposal.recurringWeekdays.length > 0 ? proposal.recurringWeekdays.join(', ') : '—',
            vigencia: periodLabel(proposal.recurringFrom, proposal.recurringTo),
        });
    }

    const rows: CompareRow[] = [];
    if (!recurring) {
        rows.push({ label: 'Fecha', values: columns.map((c) => c.fecha) });
    }
    rows.push({ label: 'Hora', values: columns.map((c) => c.hora) });
    rows.push({ label: 'Vehículo', values: columns.map((c) => c.vehiculo) });
    rows.push({ label: 'Conductor', values: columns.map((c) => c.conductor) });
    if (recurring) {
        const sharedColumn = proposal.isReplacement ? null : columns[columns.length - 1];
        if (sharedColumn) {
            rows.push({ label: 'Días', values: [sharedColumn.dias], span: true });
            rows.push({ label: 'Vigencia', values: [sharedColumn.vigencia], span: true });
        } else {
            rows.push({ label: 'Días', values: columns.map((c) => c.dias) });
            rows.push({ label: 'Vigencia', values: columns.map((c) => c.vigencia) });
        }
    }
    return { titles, rows };
}

function CompareTable({ proposal }: { proposal: DeliveryProposalDetail }) {
    const { titles, rows } = buildCompareColumns(proposal);
    const gridStyle = { gridTemplateColumns: `8rem repeat(${titles.length}, minmax(0, 1fr))` };
    return (
        <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/30 p-3 text-sm">
            <div className="grid gap-3" style={gridStyle}>
                <span />
                {titles.map((title) => (
                    <span key={title} className="font-semibold text-foreground">
                        {title}
                    </span>
                ))}
            </div>
            {rows.map((row) => (
                <div key={row.label} className="grid gap-3" style={gridStyle}>
                    <span className="text-muted-foreground">{row.label}</span>
                    {row.span ? (
                        <span className="font-medium text-foreground" style={{ gridColumn: `span ${titles.length}` }}>
                            {row.values[0]}
                        </span>
                    ) : (
                        row.values.map((value, index) => (
                            <span key={titles[index]} className="font-medium text-foreground">
                                {value}
                            </span>
                        ))
                    )}
                </div>
            ))}
        </div>
    );
}

function InfoRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span className="text-right font-medium text-foreground">{value}</span>
        </div>
    );
}

export function DeliveryProposalReviewForm({
    proposalId,
    onDone,
}: {
    proposalId: string;
    onDone: () => void;
}) {
    const { data, isPending, error } = useQuery({
        queryKey: deliveryProposalDetailQueryKey(proposalId),
        queryFn: () => apiClient.get<DeliveryProposalDetail>(`/api/delivery-proposals/${proposalId}`),
    });

    if (isPending || !data) {
        return (
            <>
                <DialogHeader>
                    <DialogTitle>Revisar programación</DialogTitle>
                    <DialogDescription>Cargando la programación del cliente.</DialogDescription>
                </DialogHeader>
                {error ? (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(error as ApiError).message ?? 'No se pudo cargar la programación.'}
                        </AlertDescription>
                    </Alert>
                ) : (
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-24 w-full" />
                    </div>
                )}
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </>
        );
    }

    return <ReviewBody proposal={data} onDone={onDone} />;
}

function ReviewBody({ proposal, onDone }: { proposal: DeliveryProposalDetail; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const trip = proposal.trips[0];
    const recurring = proposal.kind === 'ENTREGA_RECURRENTE';
    const editable = proposal.status === 'PENDIENTE' && can('deliveryProposal', 'approve');

    const fleet = useQuery({
        queryKey: ['client-fleet-active', proposal.clientId],
        queryFn: () => apiClient.get<ClientFleet>(`/api/clients/${proposal.clientId}/fleet`),
        enabled: editable,
    });

    const initial = {
        date: trip?.date ? trip.date.slice(0, 10) : null,
        time: trip?.time ?? null,
        vehicleId: trip?.vehicleId ?? '',
        driverId: trip?.driverId ?? '',
        weekdays: proposal.recurringWeekdays,
        startDate: proposal.recurringFrom ? proposal.recurringFrom.slice(0, 10) : '',
        endDate: proposal.recurringTo ? proposal.recurringTo.slice(0, 10) : '',
    };

    const [date, setDate] = useState<string | null>(initial.date);
    const [time, setTime] = useState<string | null>(initial.time);
    const [vehicleId, setVehicleId] = useState(initial.vehicleId);
    const [driverId, setDriverId] = useState(initial.driverId);
    const [weekdays, setWeekdays] = useState<WeekdayCode[]>(initial.weekdays);
    const [startDate, setStartDate] = useState(initial.startDate);
    const [endDate, setEndDate] = useState(initial.endDate);
    const [rejecting, setRejecting] = useState(false);
    const [reason, setReason] = useState('');
    const [reasonTouched, setReasonTouched] = useState(false);

    const vehicleOptions = (fleet.data?.vehicles ?? [])
        .filter((vehicle) => vehicle.isActive)
        .map((vehicle) => ({ id: vehicle.id, label: vehicle.plate }));
    if (trip && trip.vehicleId && !vehicleOptions.some((option) => option.id === trip.vehicleId)) {
        vehicleOptions.push({ id: trip.vehicleId, label: trip.vehiclePlate });
    }
    const driverOptions = (fleet.data?.drivers ?? [])
        .filter((driver) => driver.isActive)
        .map((driver) => ({ id: driver.id, label: driver.name }));
    if (trip && trip.driverId && !driverOptions.some((option) => option.id === trip.driverId)) {
        driverOptions.push({ id: trip.driverId, label: trip.driverName ?? '—' });
    }

    function toggleWeekday(day: WeekdayCode) {
        setWeekdays((current) =>
            current.includes(day) ? current.filter((item) => item !== day) : [...current, day],
        );
    }

    const complete =
        !!time &&
        !!vehicleId &&
        !!driverId &&
        (recurring
            ? weekdays.length > 0 && !!startDate && !!endDate && endDate >= startDate
            : !!date);

    const trimmedReason = reason.trim();
    const reasonError = rejecting && reasonTouched && !trimmedReason ? 'Escribe el motivo del rechazo.' : null;

    function buildApproveBody(): ApproveDeliveryProposal {
        const body: ApproveDeliveryProposal = {};
        if (vehicleId !== initial.vehicleId) body.vehicleId = vehicleId;
        if (driverId !== initial.driverId) body.driverId = driverId;
        if (time && time !== initial.time) body.time = time;
        if (!recurring) {
            if (date && date !== initial.date) body.date = date;
        } else {
            if (!sameDays(weekdays, initial.weekdays)) body.weekdays = weekdays;
            if (startDate !== initial.startDate) body.startDate = startDate;
            if (endDate !== initial.endDate) body.endDate = endDate;
        }
        return body;
    }

    async function afterDecision(message: string) {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: deliveryProposalsQueryKey }),
            queryClient.invalidateQueries({ queryKey: deliveryProposalDetailQueryKey(proposal.id) }),
            queryClient.invalidateQueries({ queryKey: ['waste-request', proposal.wasteRequestId] }),
            queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey }),
        ]);
        toast.success(message);
        onDone();
    }

    const approve = useMutation({
        mutationFn: () =>
            apiClient.post<DeliveryProposalDetail>(
                `/api/delivery-proposals/${proposal.id}/approve`,
                buildApproveBody(),
            ),
        onSuccess: (result) =>
            afterDecision(
                result.reviewAdjusted
                    ? `Programación ${result.folio} aprobada con cambios.`
                    : `Programación ${result.folio} aprobada.`,
            ),
    });

    const reject = useMutation({
        mutationFn: () =>
            apiClient.post<DeliveryProposalDetail>(`/api/delivery-proposals/${proposal.id}/reject`, {
                reason: trimmedReason,
            }),
        onSuccess: (result) => afterDecision(`Programación ${result.folio} rechazada.`),
    });

    const busy = approve.isPending || reject.isPending;
    const mutationError = (approve.error ?? reject.error) as ApiError | null;

    function handleReject() {
        if (!rejecting) {
            setRejecting(true);
            return;
        }
        setReasonTouched(true);
        if (!trimmedReason) return;
        approve.reset();
        reject.mutate();
    }

    function handleApprove() {
        if (!complete) return;
        reject.reset();
        approve.mutate();
    }

    const wastes = trip?.wastes ?? [];

    return (
        <>
            <DialogHeader>
                <DialogTitle>
                    {proposal.status === 'PENDIENTE' ? 'Revisar programación' : 'Programación'} {proposal.folio}
                </DialogTitle>
                <DialogDescription>
                    Solicitud {proposal.wasteRequestFolio} de {proposal.clientName}.
                </DialogDescription>
            </DialogHeader>

            <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto pr-1">
                {mutationError && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {mutationError.message ?? 'No se pudo procesar la programación.'}
                        </AlertDescription>
                    </Alert>
                )}

                <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/30 p-3">
                    <div className="flex items-center justify-between gap-4 text-sm">
                        <span className="text-muted-foreground">Tipo</span>
                        <DeliveryProposalKindLabel proposal={proposal} />
                    </div>
                    <div className="flex items-center justify-between gap-4 text-sm">
                        <span className="text-muted-foreground">Estado</span>
                        <DeliveryProposalStatusBadge proposal={proposal} />
                    </div>
                    <InfoRow label="Enviada el" value={formatProposedAt(proposal.proposedAt)} />
                    {proposal.reviewedAt && (
                        <InfoRow
                            label="Revisada"
                            value={`${formatProposedAt(proposal.reviewedAt)}${proposal.reviewedByName ? ` por ${proposal.reviewedByName}` : ''}`}
                        />
                    )}
                    {proposal.cancelledAt && (
                        <InfoRow label="Cancelada el" value={formatProposedAt(proposal.cancelledAt)} />
                    )}
                </div>

                {proposal.rejectionReason && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>Motivo del rechazo: {proposal.rejectionReason}</AlertDescription>
                    </Alert>
                )}
                {proposal.cancelReason && (
                    <Alert className="border-border bg-muted/50">
                        <AlertCircle />
                        <AlertDescription>Motivo de la cancelación: {proposal.cancelReason}</AlertDescription>
                    </Alert>
                )}

                <CompareTable proposal={proposal} />

                <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-semibold text-foreground">Residuos</h3>
                    {wastes.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Sin residuos indicados.</p>
                    ) : (
                        <ul className="flex flex-col gap-1 text-sm">
                            {wastes.map((waste) => (
                                <li
                                    key={waste.wasteTypeId}
                                    className="flex items-baseline justify-between gap-4"
                                >
                                    <span className="text-foreground">{waste.wasteTypeName}</span>
                                    <span className="text-muted-foreground">
                                        {waste.quantity != null
                                            ? `${waste.quantity} ${waste.measurementUnitName ?? ''}`.trim()
                                            : '—'}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                {proposal.observations && (
                    <div className="flex flex-col gap-1">
                        <h3 className="text-sm font-semibold text-foreground">Observaciones del cliente</h3>
                        <p className="text-sm text-muted-foreground">{proposal.observations}</p>
                    </div>
                )}

                {editable && (
                    <div className="flex flex-col gap-3 border-t border-border pt-4">
                        <h3 className="text-sm font-semibold text-foreground">Ajustes de la revisión</h3>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {!recurring && (
                                <div className="grid gap-2">
                                    <Label htmlFor="proposal-date">Fecha</Label>
                                    <DatePicker
                                        id="proposal-date"
                                        value={date}
                                        onChange={setDate}
                                        minDate={todayInBogota()}
                                    />
                                </div>
                            )}
                            <div className="grid gap-2">
                                <Label htmlFor="proposal-time">Hora</Label>
                                <TimePicker id="proposal-time" value={time} onChange={setTime} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="proposal-vehicle">Vehículo</Label>
                                <Select value={vehicleId || undefined} onValueChange={setVehicleId}>
                                    <SelectTrigger id="proposal-vehicle" className="w-full">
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
                                <Label htmlFor="proposal-driver">Conductor</Label>
                                <Select value={driverId || undefined} onValueChange={setDriverId}>
                                    <SelectTrigger id="proposal-driver" className="w-full">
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
                        </div>
                        {recurring && (
                            <>
                                <div className="grid gap-2">
                                    <Label>Días</Label>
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
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="grid gap-2">
                                        <Label htmlFor="proposal-start">Desde</Label>
                                        <DatePicker
                                            id="proposal-start"
                                            value={startDate}
                                            minDate={todayInBogota()}
                                            onChange={(value) => setStartDate(value ?? '')}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor="proposal-end">Hasta</Label>
                                        <DatePicker
                                            id="proposal-end"
                                            value={endDate}
                                            minDate={startDate || todayInBogota()}
                                            onChange={(value) => setEndDate(value ?? '')}
                                        />
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                )}

                {editable && rejecting && (
                    <div className="grid gap-2">
                        <Label htmlFor="proposal-reason">
                            Motivo del rechazo<span className="text-destructive"> *</span>
                        </Label>
                        <Textarea
                            id="proposal-reason"
                            autoFocus
                            value={reason}
                            maxLength={1000}
                            onChange={(event) => setReason(event.target.value)}
                            onBlur={() => setReasonTouched(true)}
                            aria-invalid={!!reasonError}
                            placeholder="Explica al cliente por qué no se aprueba."
                        />
                        {reasonError && <p className="text-xs text-destructive">{reasonError}</p>}
                    </div>
                )}
            </div>

            <DialogFooter>
                {editable ? (
                    <>
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={rejecting ? () => setRejecting(false) : onDone}
                            disabled={busy}
                        >
                            {rejecting ? 'Volver' : 'Cancelar'}
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={handleReject}
                            disabled={busy || !isOnline}
                        >
                            {reject.isPending ? 'Rechazando…' : rejecting ? 'Confirmar rechazo' : 'Rechazar'}
                        </Button>
                        {!rejecting && (
                            <Button
                                type="button"
                                onClick={handleApprove}
                                disabled={!complete || busy || !isOnline}
                            >
                                {approve.isPending ? 'Aprobando…' : 'Aprobar'}
                            </Button>
                        )}
                    </>
                ) : (
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cerrar
                    </Button>
                )}
            </DialogFooter>
        </>
    );
}
