import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DELIVERY_PROPOSAL_KIND_LABELS, type DeliveryProposal, type DeliveryProposalTrip } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '@/lib/api-client';
import { formatDateOnly } from '@/lib/date-only';
import {
    deliveryProposalStatusLabel,
    deliveryProposalStatusVariant,
    proposalWasAdjusted,
} from '@/lib/delivery-proposal';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useOnlineStatus } from '../../hooks/use-online-status';
import { deliveriesBasePath, invalidateDeliveries } from './client-deliveries-api';

function dateLabel(value: string | null) {
    return value ? formatDateOnly(value) : '—';
}

function scheduleCell(proposal: DeliveryProposal, trip: DeliveryProposalTrip | undefined) {
    if (proposal.kind === 'ENTREGA_RECURRENTE') {
        return (
            <div className="flex flex-col gap-0.5">
                <span>
                    {proposal.recurringWeekdays.join(', ') || '—'} · {trip?.time ?? '—'}
                </span>
                <span className="text-xs text-muted-foreground">
                    {dateLabel(proposal.recurringFrom)} a {dateLabel(proposal.recurringTo)}
                </span>
            </div>
        );
    }
    return (
        <span className="whitespace-nowrap">
            {dateLabel(trip?.date ?? null)}
            {trip?.time ? ` · ${trip.time}` : ''}
        </span>
    );
}

function adjustmentLines(trip: DeliveryProposalTrip | undefined): string[] {
    if (!trip) return [];
    const lines: string[] = [];
    if (trip.proposedDate !== trip.date) {
        lines.push(`Fecha: ${dateLabel(trip.proposedDate)} → ${dateLabel(trip.date)}`);
    }
    if (trip.proposedTime !== trip.time) {
        lines.push(`Hora: ${trip.proposedTime ?? '—'} → ${trip.time ?? '—'}`);
    }
    if (trip.proposedVehicleId !== trip.vehicleId) {
        lines.push(`Vehículo: ${trip.proposedVehiclePlate} → ${trip.vehiclePlate}`);
    }
    if (trip.proposedDriverId !== trip.driverId) {
        lines.push(`Conductor: ${trip.proposedDriverName ?? '—'} → ${trip.driverName ?? '—'}`);
    }
    return lines;
}

function statusCell(proposal: DeliveryProposal, trip: DeliveryProposalTrip | undefined) {
    const adjustments = proposalWasAdjusted(proposal) ? adjustmentLines(trip) : [];
    return (
        <div className="flex min-w-48 flex-col gap-1">
            <div>
                <Badge variant={deliveryProposalStatusVariant(proposal)}>{deliveryProposalStatusLabel(proposal)}</Badge>
            </div>
            {adjustments.length > 0 && (
                <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                    <li className="font-medium text-foreground">Propuesto → aprobado</li>
                    {adjustments.map((line) => (
                        <li key={line}>{line}</li>
                    ))}
                </ul>
            )}
            {proposal.status === 'RECHAZADA' && proposal.rejectionReason && (
                <p className="text-xs text-destructive">Motivo: {proposal.rejectionReason}</p>
            )}
            {proposal.status === 'CANCELADA' && proposal.cancelReason && (
                <p className="text-xs text-muted-foreground">Motivo: {proposal.cancelReason}</p>
            )}
        </div>
    );
}

export function ClientDeliveryProposalsTable({
    organizationId,
    proposals,
}: {
    organizationId: string;
    proposals: DeliveryProposal[];
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [cancelling, setCancelling] = useState<DeliveryProposal | null>(null);
    const [reason, setReason] = useState('');

    const cancel = useMutation({
        mutationFn: (proposal: DeliveryProposal) =>
            apiClient.post(`${deliveriesBasePath(organizationId)}/proposals/${proposal.id}/cancel`, {
                reason: reason.trim() || null,
            }),
        onSuccess: async () => {
            toast.success('Programación cancelada.');
            closeCancel();
            await invalidateDeliveries(queryClient, organizationId);
        },
        onError: () => invalidateDeliveries(queryClient, organizationId),
    });

    function closeCancel() {
        setCancelling(null);
        setReason('');
        cancel.reset();
    }

    return (
        <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-foreground">Programaciones enviadas</h3>
            <div className="overflow-x-auto rounded-md border">
                <Table>
                    <TableHeader className="[&_th]:static">
                        <TableRow>
                            <TableHead>Folio</TableHead>
                            <TableHead>Tipo</TableHead>
                            <TableHead>Solicitud</TableHead>
                            <TableHead>Fecha y hora</TableHead>
                            <TableHead>Vehículo</TableHead>
                            <TableHead>Conductor</TableHead>
                            <TableHead>Estado</TableHead>
                            <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {proposals.map((proposal) => {
                            const trip = proposal.trips[0];
                            return (
                                <TableRow key={proposal.id}>
                                    <TableCell className="font-mono text-[13px]">{proposal.folio}</TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap items-center gap-1">
                                            <span>{DELIVERY_PROPOSAL_KIND_LABELS[proposal.kind]}</span>
                                            {proposal.isReplacement && <Badge variant="outline">Cambio</Badge>}
                                        </div>
                                    </TableCell>
                                    <TableCell>{proposal.wasteRequestFolio}</TableCell>
                                    <TableCell>{scheduleCell(proposal, trip)}</TableCell>
                                    <TableCell>{trip?.vehiclePlate ?? '—'}</TableCell>
                                    <TableCell>{trip?.driverName ?? '—'}</TableCell>
                                    <TableCell>{statusCell(proposal, trip)}</TableCell>
                                    <TableCell>
                                        <div className="flex justify-end gap-1">
                                            {proposal.status === 'PENDIENTE' && (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    disabled={!isOnline}
                                                    onClick={() => setCancelling(proposal)}
                                                >
                                                    Cancelar
                                                </Button>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </div>

            <AlertDialog open={!!cancelling} onOpenChange={(open) => !open && closeCancel()}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Cancelar programación {cancelling?.folio}</AlertDialogTitle>
                        <AlertDialogDescription>
                            Bioger ya no revisará esta programación. Puedes enviar una nueva cuando quieras.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {cancel.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(cancel.error as ApiError).message ?? 'No se pudo cancelar la programación.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-2">
                        <Label htmlFor="cancel-proposal-reason">Motivo (opcional)</Label>
                        <Textarea
                            id="cancel-proposal-reason"
                            value={reason}
                            maxLength={500}
                            onChange={(event) => setReason(event.target.value)}
                        />
                    </div>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={cancel.isPending}>Volver</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={cancel.isPending || !isOnline}
                            onClick={(event) => {
                                event.preventDefault();
                                if (cancelling) cancel.mutate(cancelling);
                            }}
                        >
                            {cancel.isPending ? 'Cancelando…' : 'Cancelar programación'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
