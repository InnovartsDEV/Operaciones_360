import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { Tariff, TariffStatus, TreatmentWithWasteTypes } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { formatDateOnly } from '../lib/date-only';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { useParametersForType } from '../lib/waste-request-catalogs';
import { useTreatmentDisposalSiteResolver } from '../lib/disposal-sites';
import { AppLayout } from '../components/AppLayout';
import { DataTable } from '../components/data-table';
import { TariffForm, tariffsQueryKey } from '../components/forms/TariffForm';
import { treatmentsQueryKey } from '../components/forms/TreatmentForm';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../components/row-actions';
import { useOnlineStatus } from '../hooks/use-online-status';

export const Route = createFileRoute('/tariffs')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'tariff');
    },
    component: TariffsPage,
});

type TariffsResponse = { items: Tariff[]; total: number };

const STATUS_LABEL: Record<TariffStatus, string> = {
    ACTIVA: 'Activa',
    INACTIVA: 'Inactiva',
    VENCIDA: 'Vencida',
};

const STATUS_VARIANT: Record<TariffStatus, 'default' | 'outline' | 'destructive'> = {
    ACTIVA: 'default',
    INACTIVA: 'outline',
    VENCIDA: 'destructive',
};

const currencyFormatter = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

function TariffsPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();

    const { data, isPending, error } = useQuery({
        queryKey: tariffsQueryKey,
        queryFn: () => apiClient.get<TariffsResponse>('/api/tariffs'),
    });

    const tariffs = data?.items;
    const total = data?.total ?? 0;

    const vehicleTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const treatments = useQuery({
        queryKey: [...treatmentsQueryKey, 'list', { includeInactive: true, wasteTypeId: '' }],
        queryFn: () => apiClient.get<TreatmentWithWasteTypes[]>('/api/treatments?includeInactive=true'),
    });
    const resolveDisposalSite = useTreatmentDisposalSiteResolver(treatments.data);

    const [editingTariff, setEditingTariff] = useState<Tariff | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Tariff | null>(null);

    function startCreate() {
        setEditingTariff(null);
        setShowForm(true);
    }

    function startEdit(tariff: Tariff) {
        setEditingTariff(tariff);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<Tariff>(`/api/tariffs/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Tarifa eliminada.');
            await queryClient.invalidateQueries({ queryKey: tariffsQueryKey });
        },
    });

    const toggleStatus = useMutation({
        mutationFn: ({ id, status }: { id: string; status: TariffStatus }) =>
            apiClient.patch<Tariff>(`/api/tariffs/${id}/status`, { status }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: tariffsQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const columns = useMemo<ColumnDef<Tariff>[]>(
        () => [
            {
                accessorKey: 'name',
                header: 'Nombre',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <span className="block max-w-55 truncate font-medium" title={row.original.name}>
                        {row.original.name}
                    </span>
                ),
            },
            {
                accessorKey: 'value',
                header: 'Valor',
                cell: ({ row }) => currencyFormatter.format(row.original.value),
            },
            {
                accessorKey: 'annualIncreasePercent',
                header: 'Incremento anual',
                cell: ({ row }) => `${row.original.annualIncreasePercent}%`,
            },
            {
                accessorKey: 'vehicleTypeId',
                header: 'Tipo de vehículo',
                cell: ({ row }) => {
                    const id = row.original.vehicleTypeId;
                    const name = id ? (vehicleTypes.data?.find((p) => p.id === id)?.name ?? id) : '—';
                    return <span className="text-muted-foreground">{name}</span>;
                },
            },
            {
                accessorKey: 'tratamientoId',
                header: 'Tratamiento',
                cell: ({ row }) => {
                    const id = row.original.tratamientoId;
                    const name = id
                        ? (treatments.data?.find((t) => t.id === id)?.name ?? id)
                        : '—';
                    return <span className="text-muted-foreground">{name}</span>;
                },
            },
            {
                id: 'disposalSite',
                header: 'Celda de disposición',
                cell: ({ row }) => {
                    const { wasteTypeId, tratamientoId } = row.original;
                    if (!wasteTypeId || !tratamientoId) {
                        return <span className="text-muted-foreground">—</span>;
                    }
                    const site = resolveDisposalSite(wasteTypeId, tratamientoId);
                    return (
                        <span className="text-muted-foreground">
                            {site
                                ? `${site.name}${site.active === false ? ' (inactiva)' : ''}`
                                : 'Sin celda'}
                        </span>
                    );
                },
            },
            {
                accessorKey: 'expiresAt',
                header: 'Vence',
                cell: ({ row }) =>
                    row.original.expiresAt
                        ? formatDateOnly(row.original.expiresAt)
                        : '—',
            },
            {
                accessorKey: 'status',
                header: 'Estado',
                cell: ({ row }) => {
                    const tariff = row.original;
                    const canToggle = can('tariff', 'toggleActive') && tariff.status !== 'VENCIDA';
                    return canToggle ? (
                        <Badge variant={STATUS_VARIANT[tariff.status]} asChild>
                            <button
                                type="button"
                                disabled={toggleStatus.isPending}
                                onClick={() =>
                                    toggleStatus.mutate({
                                        id: tariff.id,
                                        status: tariff.status === 'ACTIVA' ? 'INACTIVA' : 'ACTIVA',
                                    })
                                }
                            >
                                {STATUS_LABEL[tariff.status]}
                            </button>
                        </Badge>
                    ) : (
                        <Badge variant={STATUS_VARIANT[tariff.status]}>{STATUS_LABEL[tariff.status]}</Badge>
                    );
                },
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Acciones</span>,
                cell: ({ row }) => (
                    <RowActions
                        label="Acciones de la tarifa"
                        items={[
                            ...(can('tariff', 'update')
                                ? [
                                      {
                                          label: 'Editar',
                                          icon: Pencil,
                                          onSelect: () => startEdit(row.original),
                                      },
                                  ]
                                : []),
                            ...(can('tariff', 'delete')
                                ? [
                                      {
                                          label: 'Eliminar',
                                          icon: Trash2,
                                          destructive: true,
                                          onSelect: () => setDeleteTarget(row.original),
                                      },
                                  ]
                                : []),
                        ]}
                    />
                ),
            },
        ],
        [can, toggleStatus, vehicleTypes.data, treatments.data, resolveDisposalSite],
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Tarifas' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Tarifas</h1>
                {can('tariff', 'create') && (
                    <Button disabled={!isOnline} onClick={startCreate}>
                        <Plus />
                        Crear tarifa
                    </Button>
                )}
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent size="form">
                    <TariffForm tariff={editingTariff ?? undefined} onDone={() => setShowForm(false)} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las tarifas.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {!isPending && (!tariffs || tariffs.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay tarifas.</p>
            )}

            {!!tariffs?.length && (
                <DataTable
                    columns={columns}
                    data={tariffs}
                    enableColumnFilters={false}
                    emptyMessage={`No hay tarifas para mostrar (${total} en total).`}
                />
            )}

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={remove.isPending}
                            onClick={() => deleteTarget && remove.mutate(deleteTarget.id)}
                        >
                            {remove.isPending ? 'Eliminando…' : 'Eliminar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}
