import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type {
    ClientRecurringDelivery,
    ClientRecurringDeliveryAction,
    ClientRecurringDeliveryStatus,
    DeliveryProposal,
} from '@repo/shared';
import { AlertCircle, Pause, Pencil, Play, Square } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '@/lib/api-client';
import { pendingReplacementRouteIds, tripForRoute } from '@/features/pom/orders/lib/delivery-proposal';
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
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { DataTable } from '@/components/data-table';
import { RowActions, type RowAction } from '@/components/row-actions';
import { useOnlineStatus } from '../../../../../hooks/use-online-status';
import { deliveriesBasePath, invalidateDeliveries } from './client-deliveries-api';
import { ClientDeliveryReplacementForm } from './ClientDeliveryReplacementForm';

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

function validityLabel(route: ClientRecurringDelivery) {
    if (route.startDate && route.endDate && route.endDate < route.startDate) {
        return `Terminada antes de iniciar (${route.startDate})`;
    }
    return `${route.startDate ?? '—'} a ${route.endDate ?? '—'}`;
}

export function ClientRecurringDeliveriesTable({
    organizationId,
    recurring,
    proposals,
}: {
    organizationId: string;
    recurring: ClientRecurringDelivery[];
    proposals?: DeliveryProposal[];
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [terminating, setTerminating] = useState<ClientRecurringDelivery | null>(null);
    const [changing, setChanging] = useState<ClientRecurringDelivery | null>(null);

    const routesInReview = useMemo(() => pendingReplacementRouteIds(proposals), [proposals]);
    const changingTrip = changing ? tripForRoute(proposals, changing.id) : null;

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

    const columns = useMemo<ColumnDef<ClientRecurringDelivery>[]>(() => {
        const busy = act.isPending || !isOnline;
        return [
            {
                id: 'actions',
                header: () => <span className="sr-only">Acciones</span>,
                enableSorting: false,
                cell: ({ row }) => {
                    const route = row.original;
                    if (route.status === 'TERMINADA') return null;
                    const inReview = routesInReview.has(route.id);
                    const items: RowAction[] = [
                        {
                            label: inReview ? 'Cambio en revisión' : 'Solicitar cambio',
                            icon: Pencil,
                            disabled: inReview || !isOnline || !proposals,
                            onSelect: () => setChanging(route),
                        },
                        route.status === 'ACTIVA'
                            ? {
                                  label: 'Pausar',
                                  icon: Pause,
                                  disabled: busy,
                                  onSelect: () => act.mutate({ id: route.id, action: 'PAUSAR' }),
                              }
                            : {
                                  label: 'Reanudar',
                                  icon: Play,
                                  disabled: busy,
                                  onSelect: () => act.mutate({ id: route.id, action: 'REANUDAR' }),
                              },
                        {
                            label: 'Terminar',
                            icon: Square,
                            destructive: true,
                            separatorBefore: true,
                            disabled: busy,
                            onSelect: () => setTerminating(route),
                        },
                    ];
                    return (
                        <RowActions
                            label={`Acciones de las entregas recurrentes ${route.referenceFolio ?? ''}`.trim()}
                            items={items}
                        />
                    );
                },
            },
            {
                id: 'reference',
                header: 'Solicitud',
                accessorFn: (route) => route.referenceFolio ?? '',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <span className="font-mono text-[13px] text-foreground">{row.original.referenceFolio ?? '—'}</span>
                ),
            },
            {
                id: 'schedule',
                header: 'Días y hora',
                accessorFn: (route) => `${route.weekdays.join(', ')} ${route.time ?? ''}`,
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => (
                    <span className="text-[13px] text-foreground">
                        {row.original.weekdays.join(', ') || '—'}
                        {row.original.time ? ` · ${row.original.time}` : ''}
                    </span>
                ),
            },
            {
                id: 'validity',
                header: 'Vigencia',
                accessorFn: validityLabel,
                meta: { mobileLabel: 'Vigencia' },
                cell: ({ row }) => (
                    <span className="whitespace-nowrap text-[13px] text-muted-foreground">
                        {validityLabel(row.original)}
                    </span>
                ),
            },
            {
                id: 'fleet',
                header: 'Vehículo y conductor',
                accessorFn: (route) => `${route.vehiclePlate ?? ''} ${route.driverName ?? ''}`,
                meta: { mobileLabel: 'Vehículo' },
                cell: ({ row }) => (
                    <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-[13px] text-foreground">{row.original.vehiclePlate ?? '—'}</span>
                        <span className="text-xs text-muted-foreground">{row.original.driverName ?? 'Sin conductor'}</span>
                    </div>
                ),
            },
            {
                id: 'status',
                header: 'Estado',
                accessorFn: (route) => STATUS_LABEL[route.status],
                meta: { mobileLabel: 'Estado' },
                cell: ({ row }) => (
                    <div className="flex flex-wrap gap-1">
                        <Badge variant={STATUS_VARIANT[row.original.status]}>{STATUS_LABEL[row.original.status]}</Badge>
                        {routesInReview.has(row.original.id) && <Badge variant="outline">Cambio en revisión</Badge>}
                    </div>
                ),
            },
        ];
    }, [act, isOnline, proposals, routesInReview]);

    return (
        <>
            {act.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(act.error as ApiError).message ?? 'No se pudo actualizar la entrega recurrente.'}
                    </AlertDescription>
                </Alert>
            )}

            <DataTable
                columns={columns}
                data={recurring}
                getRowId={(route) => route.id}
                enableColumnFilters={false}
                pageSizeOptions={[10, 25, 50]}
                defaultPageSize={10}
                emptyMessage="No tienes entregas recurrentes programadas."
            />

            <ResponsiveDialog open={!!changing} onOpenChange={(open) => !open && setChanging(null)}>
                <ResponsiveDialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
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
                </ResponsiveDialogContent>
            </ResponsiveDialog>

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
        </>
    );
}
