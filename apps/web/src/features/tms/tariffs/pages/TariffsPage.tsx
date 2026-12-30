import { EmptyState } from '@/components/empty-state';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { TarifaResiduo, TarifaVehiculo, TariffStatus } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, RecycleIcon, CarIcon } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { truncateText } from '../../../../lib/utils';
import { formatDateOnly } from '../../../../lib/date-only';
import { usePermissions } from '../../../../lib/permissions';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { TARIFF_STATUS_CLASS, TARIFF_STATUS_LABEL, tariffCurrency, tarifasResiduoQueryKey, tarifasVehiculoQueryKey, type TarifasPage } from '../../../../lib/tariffs';
import { AppLayout } from '../../../../components/AppLayout';
import { DataTable } from '../../../../components/data-table';
import { TarifaResiduoForm } from '../components/TarifaResiduoForm';
import { TarifaVehiculoForm } from '../components/TarifaVehiculoForm';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { getRouteApi } from '@tanstack/react-router';

const routeApi = getRouteApi('/tariffs');

export type TariffsSearch = {
    crear?: 'residuo' | 'vehiculo';
    wasteTypeId?: string;
    tratamientoId?: string;
    measurementUnitId?: string;
    vehicleTypeId?: string;
    volverSolicitud?: string;
};

export const searchString = (value: unknown) =>
    typeof value === 'string' && value.trim() ? value : undefined;



type TarifaKind = 'residuo' | 'vehiculo';

const KIND_CONFIG = {
    residuo: { path: '/api/tariffs/items', queryKey: tarifasResiduoQueryKey },
    vehiculo: { path: '/api/tariffs/vehicles', queryKey: tarifasVehiculoQueryKey },
} as const;

function useTarifaMutations(kind: TarifaKind, onDeleted: () => void) {
    const queryClient = useQueryClient();
    const { path, queryKey } = KIND_CONFIG[kind];

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete(`${path}/${id}`),
        onSuccess: async () => {
            onDeleted();
            toast.success('Tarifa eliminada.');
            await queryClient.invalidateQueries({ queryKey });
        },
    });

    const toggleStatus = useMutation({
        mutationFn: ({ id, status }: { id: string; status: TariffStatus }) =>
            apiClient.patch(`${path}/${id}/status`, { status }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    return { remove, toggleStatus };
}

type StatusCellProps = {
    id: string;
    status: TariffStatus;
    disabled: boolean;
    onToggle: (id: string, status: TariffStatus) => void;
    canToggle: boolean;
};

function StatusCell({ id, status, disabled, onToggle, canToggle }: StatusCellProps) {
    if (canToggle && status !== 'VENCIDA') {
        return (
            <Badge variant="outline" className={TARIFF_STATUS_CLASS[status]} asChild>
                <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onToggle(id, status === 'ACTIVA' ? 'INACTIVA' : 'ACTIVA')}
                >
                    {TARIFF_STATUS_LABEL[status]}
                </button>
            </Badge>
        );
    }
    return (
        <Badge variant="outline" className={TARIFF_STATUS_CLASS[status]}>
            {TARIFF_STATUS_LABEL[status]}
        </Badge>
    );
}

function DeleteDialog({
    target,
    pending,
    onCancel,
    onConfirm,
}: {
    target: { id: string; name: string } | null;
    pending: boolean;
    onCancel: () => void;
    onConfirm: (id: string) => void;
}) {
    return (
        <AlertDialog open={!!target} onOpenChange={(open) => !open && onCancel()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>¿Eliminar {target?.name}?</AlertDialogTitle>
                    <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction disabled={pending} onClick={() => target && onConfirm(target.id)}>
                        {pending ? 'Eliminando…' : 'Eliminar'}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

function TabBody<T extends { id: string }>({
    items,
    total,
    isPending,
    error,
    columns,
}: {
    items: T[] | undefined;
    total: number;
    isPending: boolean;
    error: unknown;
    columns: ColumnDef<T>[];
}) {
    return (
        <>
            {!!error && (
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

            {!isPending && (!items || items.length === 0) && (
                <EmptyState
                    title="Todavía no hay tarifas"
                    description="Crea la primera tarifa para cotizar servicios."
                />
            )}

            {!!items?.length && (
                <DataTable
                    columns={columns}
                    data={items}
                    enableColumnFilters={false}
                    emptyMessage={`No hay tarifas para mostrar (${total} en total).`}
                />
            )}
        </>
    );
}

function expiresCell(value: string | null) {
    return value ? formatDateOnly(value) : '—';
}

function ResiduoTab({
    showForm,
    setShowForm,
    defaults,
    onDefaultsUsed,
    onCreatedFromDefaults,
}: {
    showForm: boolean;
    setShowForm: (open: boolean) => void;
    defaults?: Pick<TariffsSearch, 'wasteTypeId' | 'tratamientoId' | 'measurementUnitId'>;
    onDefaultsUsed: () => void;
    onCreatedFromDefaults?: () => void;
}) {
    const { can } = usePermissions();
    const [editing, setEditing] = useState<TarifaResiduo | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<TarifaResiduo | null>(null);

    const { data, isPending, error } = useQuery({
        queryKey: tarifasResiduoQueryKey,
        queryFn: () => apiClient.get<TarifasPage<TarifaResiduo>>('/api/tariffs/items'),
    });
    const { remove, toggleStatus } = useTarifaMutations('residuo', () => setDeleteTarget(null));
    const { mutate: toggle, isPending: toggling } = toggleStatus;
    const terms = useBusinessTerms();
    const { wasteEnabled } = terms;

    const columns = useMemo<ColumnDef<TarifaResiduo>[]>(
        () => [
            {
                accessorKey: 'name',
                header: 'Nombre',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <span className="block font-medium" title={row.original.name}>
                        {truncateText(row.original.name, 30)}
                    </span>
                ),
            },
            {
                id: 'wasteType',
                accessorFn: (row) => row.wasteType?.name ?? '',
                header: terms.itemTitle,
                cell: ({ row }) => (
                    <span className="text-muted-foreground">{row.original.wasteType?.name ?? '—'}</span>
                ),
            },
            ...(wasteEnabled
                ? ([
            {
                id: 'tratamiento',
                accessorFn: (row) => row.tratamiento?.name ?? '',
                header: 'Tratamiento',
                cell: ({ row }) => (
                    <span className="text-muted-foreground">{row.original.tratamiento?.name ?? '—'}</span>
                ),
            },
                  ] satisfies ColumnDef<TarifaResiduo>[])
                : []),
            {
                id: 'measurementUnit',
                accessorFn: (row) => row.measurementUnit?.name ?? '',
                header: 'Unidad',
                cell: ({ row }) => (
                    <span className="text-muted-foreground">{row.original.measurementUnit?.name ?? '—'}</span>
                ),
            },
            ...(wasteEnabled
                ? ([
                      {
                          id: 'disposalSite',
                          accessorFn: (row) => row.disposalSite?.name ?? '',
                          header: 'Celda',
                          cell: ({ row }) => (
                              <span className="text-muted-foreground">
                                  {row.original.disposalSite?.name ?? 'Sin celda'}
                              </span>
                          ),
                      },
                  ] satisfies ColumnDef<TarifaResiduo>[])
                : []),
            {
                accessorKey: 'value',
                header: 'Valor/unidad',
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => tariffCurrency.format(row.original.value),
            },
            {
                accessorKey: 'status',
                header: 'Estado',
                cell: ({ row }) => (
                    <StatusCell
                        id={row.original.id}
                        status={row.original.status}
                        disabled={toggling}
                        canToggle={can('tariff', 'toggleActive')}
                        onToggle={(id, status) => toggle({ id, status })}
                    />
                ),
            },
            {
                accessorKey: 'expiresAt',
                header: 'Vence',
                cell: ({ row }) => expiresCell(row.original.expiresAt),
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
                                          onSelect: () => {
                                              setEditing(row.original);
                                              setShowForm(true);
                                          },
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
        [can, toggle, toggling, setShowForm, terms.itemTitle, wasteEnabled],
    );

    return (
        <>
            <ResponsiveDialog
                open={showForm}
                onOpenChange={(open) => {
                    setShowForm(open);
                    if (!open) {
                        setEditing(null);
                        onDefaultsUsed();
                    }
                }}
            >
                <ResponsiveDialogContent
                    size="form"
                    className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0"
                >
                    <TarifaResiduoForm
                        key={editing?.id ?? (defaults ? 'new-prefilled' : 'new')}
                        tarifa={editing ?? undefined}
                        defaults={editing ? undefined : defaults}
                        onSaved={!editing && defaults ? onCreatedFromDefaults : undefined}
                        onDone={() => {
                            setShowForm(false);
                            setEditing(null);
                            onDefaultsUsed();
                        }}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>
            <TabBody
                items={data?.items}
                total={data?.total ?? 0}
                isPending={isPending}
                error={error}
                columns={columns}
            />
            <DeleteDialog
                target={deleteTarget}
                pending={remove.isPending}
                onCancel={() => setDeleteTarget(null)}
                onConfirm={(id) => remove.mutate(id)}
            />
        </>
    );
}

function VehiculoTab({
    showForm,
    setShowForm,
    defaults,
    onDefaultsUsed,
    onCreatedFromDefaults,
}: {
    showForm: boolean;
    setShowForm: (open: boolean) => void;
    defaults?: Pick<TariffsSearch, 'vehicleTypeId'>;
    onDefaultsUsed: () => void;
    onCreatedFromDefaults?: () => void;
}) {
    const { can } = usePermissions();
    const [editing, setEditing] = useState<TarifaVehiculo | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<TarifaVehiculo | null>(null);

    const { data, isPending, error } = useQuery({
        queryKey: tarifasVehiculoQueryKey,
        queryFn: () => apiClient.get<TarifasPage<TarifaVehiculo>>('/api/tariffs/vehicles'),
    });
    const { remove, toggleStatus } = useTarifaMutations('vehiculo', () => setDeleteTarget(null));
    const { mutate: toggle, isPending: toggling } = toggleStatus;

    const columns = useMemo<ColumnDef<TarifaVehiculo>[]>(
        () => [
            {
                accessorKey: 'name',
                header: 'Nombre',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <span className="block font-medium" title={row.original.name}>
                        {truncateText(row.original.name, 30)}
                    </span>
                ),
            },
            {
                id: 'vehicleType',
                accessorFn: (row) => row.vehicleType?.name ?? '',
                header: 'Tipo de vehículo',
                cell: ({ row }) => (
                    <span className="text-muted-foreground">{row.original.vehicleType?.name ?? '—'}</span>
                ),
            },
            {
                accessorKey: 'value',
                header: 'Valor/viaje',
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => tariffCurrency.format(row.original.value),
            },
            {
                accessorKey: 'status',
                header: 'Estado',
                cell: ({ row }) => (
                    <StatusCell
                        id={row.original.id}
                        status={row.original.status}
                        disabled={toggling}
                        canToggle={can('tariff', 'toggleActive')}
                        onToggle={(id, status) => toggle({ id, status })}
                    />
                ),
            },
            {
                accessorKey: 'expiresAt',
                header: 'Vence',
                cell: ({ row }) => expiresCell(row.original.expiresAt),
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
                                          onSelect: () => {
                                              setEditing(row.original);
                                              setShowForm(true);
                                          },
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
        [can, toggle, toggling, setShowForm],
    );

    return (
        <>
            <ResponsiveDialog
                open={showForm}
                onOpenChange={(open) => {
                    setShowForm(open);
                    if (!open) {
                        setEditing(null);
                        onDefaultsUsed();
                    }
                }}
            >
                <ResponsiveDialogContent
                    size="form"
                    className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0"
                >
                    <TarifaVehiculoForm
                        key={editing?.id ?? (defaults ? 'new-prefilled' : 'new')}
                        tarifa={editing ?? undefined}
                        defaults={editing ? undefined : defaults}
                        onSaved={!editing && defaults ? onCreatedFromDefaults : undefined}
                        onDone={() => {
                            setShowForm(false);
                            setEditing(null);
                            onDefaultsUsed();
                        }}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>
            <TabBody
                items={data?.items}
                total={data?.total ?? 0}
                isPending={isPending}
                error={error}
                columns={columns}
            />
            <DeleteDialog
                target={deleteTarget}
                pending={remove.isPending}
                onCancel={() => setDeleteTarget(null)}
                onConfirm={(id) => remove.mutate(id)}
            />
        </>
    );
}

export function TariffsPage() {
    const { can } = usePermissions();
    const terms = useBusinessTerms();
    const isOnline = useOnlineStatus();
    const search = routeApi.useSearch();
    const navigate = routeApi.useNavigate();
    const canCreate = can('tariff', 'create');
    const prefill =
        search.crear === 'residuo' && canCreate
            ? {
                  wasteTypeId: search.wasteTypeId,
                  tratamientoId: search.tratamientoId,
                  measurementUnitId: search.measurementUnitId,
              }
            : undefined;
    const vehiculoPrefill =
        search.crear === 'vehiculo' && canCreate ? { vehicleTypeId: search.vehicleTypeId } : undefined;
    const [tab, setTab] = useState<TarifaKind>('residuo');
    const [showResiduoForm, setShowResiduoForm] = useState(false);
    const clearPrefill = () => {
        if (search.crear) void navigate({ search: {}, replace: true });
    };
    const [showVehiculoForm, setShowVehiculoForm] = useState(false);
    const returnToRequest = search.volverSolicitud
        ? () =>
              void navigate({
                  to: '/orders',
                  search: { solicitud: search.volverSolicitud, cotizar: true },
              })
        : undefined;

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Tarifas' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Tarifas</h1>
                {can('tariff', 'create') && (
                    <Button
                        disabled={!isOnline}
                        onClick={() => (tab === 'residuo' ? setShowResiduoForm(true) : setShowVehiculoForm(true))}
                    >
                        <Plus />
                        {tab === 'residuo' ? `Crear tarifa de ${terms.item}` : 'Crear tarifa de vehículo'}
                    </Button>
                )}
            </div>

            <Tabs
                value={prefill ? 'residuo' : vehiculoPrefill ? 'vehiculo' : tab}
                onValueChange={(value) => setTab(value as TarifaKind)}
            >
                <TabsList variant="line" className="mt-4">
                    <TabsTrigger value="residuo">
                        <RecycleIcon/>
                        {terms.itemTitle}
                    </TabsTrigger>
                    <TabsTrigger value="vehiculo">
                        <CarIcon/>
                        Vehículo
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="residuo" className="flex flex-col gap-4">
                    <ResiduoTab
                        showForm={showResiduoForm || !!prefill}
                        setShowForm={setShowResiduoForm}
                        defaults={prefill}
                        onDefaultsUsed={clearPrefill}
                        onCreatedFromDefaults={returnToRequest}
                    />
                </TabsContent>
                <TabsContent value="vehiculo" className="flex flex-col gap-4">
                    <VehiculoTab
                        showForm={showVehiculoForm || !!vehiculoPrefill}
                        setShowForm={setShowVehiculoForm}
                        defaults={vehiculoPrefill}
                        onDefaultsUsed={clearPrefill}
                        onCreatedFromDefaults={returnToRequest}
                    />
                </TabsContent>
            </Tabs>
        </AppLayout>
    );
}
