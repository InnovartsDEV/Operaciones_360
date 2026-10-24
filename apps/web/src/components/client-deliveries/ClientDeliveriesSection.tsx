import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
    ClientRecurringDelivery,
    ClientRecurringDeliveryAction,
    ClientRecurringDeliveryStatus,
} from '@repo/shared';
import { AlertCircle, CalendarPlus, Pause, Pencil, Play, Repeat, Square } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '@/lib/api-client';
import { pendingReplacementRouteIds, tripForRoute } from '@/lib/delivery-proposal';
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
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useOnlineStatus } from '../../hooks/use-online-status';
import {
    deliveriesBasePath,
    invalidateDeliveries,
    useDeliveryProposals,
    useDeliveryReferences,
    useRecurringDeliveries,
} from './client-deliveries-api';
import { ClientDeliveryForm } from './ClientDeliveryForm';
import { ClientDeliveryProposalsTable } from './ClientDeliveryProposalsTable';
import { ClientDeliveryReplacementForm } from './ClientDeliveryReplacementForm';
import { ClientRecurringDeliveryForm } from './ClientRecurringDeliveryForm';

const STATUS_LABEL: Record<ClientRecurringDeliveryStatus, string> = {
    ACTIVA: 'Activa',
    PAUSADA: 'Pausada',
    TERMINADA: 'Terminada',
};

const STATUS_VARIANT: Record<ClientRecurringDeliveryStatus, 'default' | 'secondary' | 'outline'> = {
    ACTIVA: 'default',
    PAUSADA: 'secondary',
    TERMINADA: 'outline',
};

export function ClientDeliveriesSection({ organizationId }: { organizationId: string }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const references = useDeliveryReferences(organizationId);
    const recurring = useRecurringDeliveries(organizationId);
    const proposals = useDeliveryProposals(organizationId);
    const [dialog, setDialog] = useState<'single' | 'recurring' | null>(null);
    const [terminating, setTerminating] = useState<ClientRecurringDelivery | null>(null);
    const [changing, setChanging] = useState<ClientRecurringDelivery | null>(null);

    const hasReferences = (references.data?.length ?? 0) > 0;
    const routesInReview = pendingReplacementRouteIds(proposals.data);
    const changingTrip = changing ? tripForRoute(proposals.data, changing.id) : null;

    const act = useMutation({
        mutationFn: ({ id, action }: { id: string; action: ClientRecurringDeliveryAction['action'] }) =>
            apiClient.patch(`${deliveriesBasePath(organizationId)}/recurring/${id}`, { action }),
        onSuccess: async (_data, variables) => {
            toast.success(
                variables.action === 'PAUSAR'
                    ? 'Entregas pausadas.'
                    : variables.action === 'REANUDAR'
                      ? 'Entregas reanudadas.'
                      : 'Entregas terminadas.',
            );
            setTerminating(null);
            await invalidateDeliveries(queryClient, organizationId);
        },
    });

    function closeDialog() {
        setDialog(null);
    }

    return (
        <section className="flex flex-col gap-4 rounded-lg border p-4" aria-labelledby="client-deliveries-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <h2 id="client-deliveries-title" className="text-lg font-semibold text-foreground">
                        Entregas en planta
                    </h2>
                    <p className="text-sm text-muted-foreground">
                        {hasReferences
                            ? 'Propón las entregas de residuos que llevas con tu propia flota; Bioger las revisa y confirma.'
                            : 'Disponible cuando tengas una solicitud sin recogida aceptada con contrato vigente.'}
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button disabled={!hasReferences || !isOnline} onClick={() => setDialog('single')}>
                        <CalendarPlus />
                        Programar entrega
                    </Button>
                    <Button
                        variant="outline"
                        disabled={!hasReferences || !isOnline}
                        onClick={() => setDialog('recurring')}
                    >
                        <Repeat />
                        Programar entregas recurrentes
                    </Button>
                </div>
            </div>

            {act.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(act.error as ApiError).message ?? 'No se pudo actualizar la entrega recurrente.'}
                    </AlertDescription>
                </Alert>
            )}

            {recurring.isPending ? (
                <Skeleton className="h-16 w-full rounded-lg" />
            ) : (recurring.data?.length ?? 0) > 0 ? (
                <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-medium text-foreground">Entregas recurrentes</h3>
                    <div className="overflow-x-auto rounded-md border">
                        <Table>
                            <TableHeader className="[&_th]:static">
                                <TableRow>
                                    <TableHead>Solicitud</TableHead>
                                    <TableHead>Días</TableHead>
                                    <TableHead>Hora</TableHead>
                                    <TableHead>Vigencia</TableHead>
                                    <TableHead>Vehículo</TableHead>
                                    <TableHead>Conductor</TableHead>
                                    <TableHead>Estado</TableHead>
                                    <TableHead className="text-right">Acciones</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {recurring.data?.map((route) => (
                                    <TableRow key={route.id}>
                                        <TableCell>{route.referenceFolio ?? '—'}</TableCell>
                                        <TableCell>{route.weekdays.join(', ')}</TableCell>
                                        <TableCell>{route.time ?? '—'}</TableCell>
                                        <TableCell className="whitespace-nowrap">
                                            {route.startDate && route.endDate && route.endDate < route.startDate
                                                ? `Terminada antes de iniciar (${route.startDate})`
                                                : `${route.startDate ?? '—'} a ${route.endDate ?? '—'}`}
                                        </TableCell>
                                        <TableCell>{route.vehiclePlate ?? '—'}</TableCell>
                                        <TableCell>{route.driverName ?? '—'}</TableCell>
                                        <TableCell>
                                            <div className="flex flex-wrap gap-1">
                                                <Badge variant={STATUS_VARIANT[route.status]}>
                                                    {STATUS_LABEL[route.status]}
                                                </Badge>
                                                {routesInReview.has(route.id) && (
                                                    <Badge variant="outline">Cambio en revisión</Badge>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex justify-end gap-1">
                                                {route.status !== 'TERMINADA' && (
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        disabled={
                                                            routesInReview.has(route.id) ||
                                                            !isOnline ||
                                                            !proposals.data
                                                        }
                                                        onClick={() => setChanging(route)}
                                                    >
                                                        <Pencil />
                                                        Solicitar cambio
                                                    </Button>
                                                )}
                                                {route.status === 'ACTIVA' && (
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        disabled={act.isPending || !isOnline}
                                                        onClick={() => act.mutate({ id: route.id, action: 'PAUSAR' })}
                                                    >
                                                        <Pause />
                                                        Pausar
                                                    </Button>
                                                )}
                                                {route.status === 'PAUSADA' && (
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        disabled={act.isPending || !isOnline}
                                                        onClick={() => act.mutate({ id: route.id, action: 'REANUDAR' })}
                                                    >
                                                        <Play />
                                                        Reanudar
                                                    </Button>
                                                )}
                                                {route.status !== 'TERMINADA' && (
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        disabled={act.isPending || !isOnline}
                                                        onClick={() => setTerminating(route)}
                                                    >
                                                        <Square />
                                                        Terminar
                                                    </Button>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </div>
            ) : null}

            {proposals.isPending ? (
                <Skeleton className="h-16 w-full rounded-lg" />
            ) : (proposals.data?.length ?? 0) > 0 ? (
                <ClientDeliveryProposalsTable organizationId={organizationId} proposals={proposals.data ?? []} />
            ) : null}

            <Dialog open={!!changing} onOpenChange={(open) => !open && setChanging(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                    {changing && (
                        <ClientDeliveryReplacementForm
                            key={changing.id}
                            organizationId={organizationId}
                            target={{
                                type: 'route',
                                id: changing.id,
                                label: `Entregas recurrentes de la solicitud ${changing.referenceFolio ?? ''}`.trim(),
                                weekdays: changing.weekdays,
                                time: changing.time,
                                startDate: changing.startDate,
                                endDate: changing.endDate,
                                vehicleId: changingTrip?.vehicleId ?? null,
                                driverId: changingTrip?.driverId ?? null,
                                vehiclePlate: changing.vehiclePlate,
                                driverName: changing.driverName,
                            }}
                            onDone={() => setChanging(null)}
                        />
                    )}
                </DialogContent>
            </Dialog>

            <Dialog open={dialog !== null} onOpenChange={(open) => !open && closeDialog()}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                    {dialog === 'single' && references.data && (
                        <ClientDeliveryForm
                            organizationId={organizationId}
                            references={references.data}
                            onDone={closeDialog}
                        />
                    )}
                    {dialog === 'recurring' && references.data && (
                        <ClientRecurringDeliveryForm
                            organizationId={organizationId}
                            references={references.data}
                            onDone={closeDialog}
                        />
                    )}
                </DialogContent>
            </Dialog>

            <AlertDialog open={!!terminating} onOpenChange={(open) => !open && setTerminating(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Terminar entregas recurrentes</AlertDialogTitle>
                        <AlertDialogDescription>
                            Se cancelarán las entregas futuras de esta programación. Esta acción no se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={act.isPending}
                            onClick={(event) => {
                                event.preventDefault();
                                if (terminating) act.mutate({ id: terminating.id, action: 'TERMINAR' });
                            }}
                        >
                            Terminar
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </section>
    );
}
