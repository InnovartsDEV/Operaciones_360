import { statusBadgeClass } from '@/lib/tone-colors';
import { useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AxleConfiguration } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { axleConfigurationsPageQuery, axleConfigurationsQueryKey, useVehicleTypeParameters } from '../../../../lib/axle-configurations';
import { AppLayout } from '../../../../components/AppLayout';
import { AxleConfigurationForm } from '../components/AxleConfigurationForm';
import { DataTable } from '../../../../components/data-table';
import { TruncatedText } from '../../../../components/truncated-text';
import { SearchInput } from '../../../../components/search-input';
import { useDebouncedValue } from '../../../../hooks/use-debounced-value';
import { DEFAULT_PAGE_SIZE } from '../../../../lib/page-size';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Label } from '../../../../components/ui/label';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const ALL_TYPES = '__all__';
const numberFormatter = new Intl.NumberFormat('es-CO');

function undefinedOr(value: number | null, format: (n: number) => string) {
    return value === null ? <span className="text-muted-foreground">Sin definir</span> : format(value);
}

export function AxleConfigurationsPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const { data: vehicleTypes } = useVehicleTypeParameters();
    const [vehicleTypeId, setVehicleTypeId] = useState<string>(ALL_TYPES);
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);
    const [offset, setOffset] = useState(0);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const {
        data: page,
        isPending,
        error,
    } = useQuery(
        axleConfigurationsPageQuery({
            vehicleTypeId: vehicleTypeId === ALL_TYPES ? undefined : vehicleTypeId,
            search: debouncedSearch,
            offset,
            pageSize,
        }),
    );
    const configurations = page?.items;
    const total = page?.total ?? 0;
    const hasFilters = debouncedSearch.trim() !== '' || vehicleTypeId !== ALL_TYPES;

    const [editing, setEditing] = useState<AxleConfiguration | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<AxleConfiguration | null>(null);

    function startCreate() {
        setEditing(null);
        setShowForm(true);
    }

    function startEdit(config: AxleConfiguration) {
        setEditing(config);
        setShowForm(true);
    }

    async function refresh() {
        await queryClient.invalidateQueries({ queryKey: axleConfigurationsQueryKey });
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<AxleConfiguration>(`/api/axle-configurations/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Configuración de ejes eliminada.');
            await refresh();
        },
        onError: (error) => {
            setDeleteTarget(null);
            toast.error((error as ApiError).message ?? 'No se pudo eliminar la configuración de ejes.');
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<AxleConfiguration>(`/api/axle-configurations/${id}/active`, { active }),
        onSuccess: refresh,
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const typeName = (config: AxleConfiguration) => config.vehicleType?.name ?? '—';
    const ejesLabel = (config: AxleConfiguration) => undefinedOr(config.numeroEjes, (n) => String(n));

    const renderStatus = (config: AxleConfiguration) =>
        can('axleConfiguration', 'toggleActive') ? (
            <Badge variant="outline" className={statusBadgeClass(config.active)} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() => toggleActive.mutate({ id: config.id, active: !config.active })}
                >
                    {config.active ? 'Activo' : 'Inactivo'}
                </button>
            </Badge>
        ) : (
            <Badge variant="outline" className={statusBadgeClass(config.active)}>{config.active ? 'Activo' : 'Inactivo'}</Badge>
        );

    const renderActions = (config: AxleConfiguration) => (
        <RowActions
            label="Acciones de la configuración de ejes"
            items={[
                ...(can('axleConfiguration', 'update')
                    ? [{ label: 'Editar', icon: Pencil, onSelect: () => startEdit(config) }]
                    : []),
                ...(can('axleConfiguration', 'delete')
                    ? [
                          {
                              label: 'Eliminar',
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setDeleteTarget(config),
                          },
                      ]
                    : []),
            ]}
        />
    );

    const columns: ColumnDef<AxleConfiguration>[] = [
        {
            id: 'actions',
            header: 'Acciones',
            enableSorting: false,
            cell: ({ row }) => renderActions(row.original),
        },
        {
            id: 'vehicleType',
            accessorFn: (row) => row.vehicleType?.name ?? '',
            header: 'Tipo de vehículo',
            meta: { mobile: 'subtitle' },
            cell: ({ row }) => (
                <TruncatedText
                    value={typeName(row.original)}
                    width="max-w-48"
                    className="text-muted-foreground"
                />
            ),
        },
        {
            accessorKey: 'designacion',
            header: 'Designación',
            meta: { mobile: 'title' },
            cell: ({ row }) => (
                <span className="font-mono text-xs font-medium text-foreground">
                    {row.original.designacion}
                </span>
            ),
        },
        {
            accessorKey: 'numeroEjes',
            header: 'Nº de ejes',
            cell: ({ row }) => (
                <span className="tabular-nums">{ejesLabel(row.original)}</span>
            ),
        },
        {
            accessorKey: 'pesoMaximoKg',
            header: 'Peso máximo (kg)',
            cell: ({ row }) => (
                <span className="tabular-nums">
                    {undefinedOr(row.original.pesoMaximoKg, (n) => numberFormatter.format(n))}
                </span>
            ),
        },
        {
            accessorKey: 'toleranciaPositivaPct',
            header: 'Tolerancia (%)',
            cell: ({ row }) => (
                <span className="tabular-nums">
                    {undefinedOr(row.original.toleranciaPositivaPct, (n) => numberFormatter.format(n))}
                </span>
            ),
        },
        {
            id: 'active',
            accessorFn: (row) => (row.active ? 'Activo' : 'Inactivo'),
            header: 'Estado',
            cell: ({ row }) => renderStatus(row.original),
        },
    ];

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Configuración de ejes' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Configuración de ejes</h1>
                {can('axleConfiguration', 'create') && (
                    <Button disabled={!isOnline} onClick={startCreate}>
                        <Plus />
                        Crear configuración de ejes
                    </Button>
                )}
            </div>

            <div className="@container w-full">
                <div className="grid gap-3 @md:grid-cols-[15rem_minmax(0,1fr)]">
                    <div className="grid gap-2">
                        <Label htmlFor="filter-axle-vehicle-type">Tipo de vehículo</Label>
                        <Select
                            value={vehicleTypeId}
                            onValueChange={(value) => {
                                setVehicleTypeId(value);
                                setOffset(0);
                            }}
                        >
                            <SelectTrigger id="filter-axle-vehicle-type" className="w-full">
                                <SelectValue placeholder="Todos los tipos de vehículo" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL_TYPES}>Todos los tipos de vehículo</SelectItem>
                                {vehicleTypes?.map((type) => (
                                    <SelectItem key={type.id} value={type.id}>
                                        {type.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid min-w-0 gap-2">
                        <Label htmlFor="filter-search-axle-configurations">Buscar</Label>
                        <SearchInput
                            className="max-w-none min-w-0"
                            id="filter-search-axle-configurations"
                            value={search}
                            onValueChange={(value) => {
                                setSearch(value);
                                setOffset(0);
                            }}
                            placeholder="Buscar por designación"
                            aria-label="Buscar configuraciones de ejes"
                        />
                    </div>
                </div>
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent size="wide" className="max-h-[90vh] overflow-y-auto">
                    <AxleConfigurationForm
                        axleConfiguration={editing ?? undefined}
                        defaultVehicleTypeId={vehicleTypeId === ALL_TYPES ? undefined : vehicleTypeId}
                        onDone={() => setShowForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las configuraciones de ejes.'}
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

            {!isPending && !error && (
                <DataTable
                    columns={columns}
                    data={configurations ?? []}
                    enableColumnFilters={false}
                    manualPagination
                    rowCount={total}
                    pagination={{
                        pageIndex: Math.max(0, Math.floor(offset / pageSize)),
                        pageSize,
                    }}
                    onPaginationChange={(updater) => {
                        const current = {
                            pageIndex: Math.max(0, Math.floor(offset / pageSize)),
                            pageSize,
                        };
                        const next = typeof updater === 'function' ? updater(current) : updater;
                        setPageSize(next.pageSize);
                        setOffset(next.pageIndex * next.pageSize);
                    }}
                    emptyTitle={hasFilters ? 'Sin coincidencias' : 'Todavía no hay configuraciones de ejes'}
                    emptyMessage={
                        hasFilters
                            ? 'No hay configuraciones de ejes que coincidan con los filtros.'
                            : 'Crea la primera configuración para calcular viajes por vehículo.'
                    }
                />
            )}

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.designacion}?</AlertDialogTitle>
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
