import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AxleConfiguration } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import {
    axleConfigurationsPageQuery,
    axleConfigurationsQueryKey,
    useVehicleTypeParameters,
} from '../lib/axle-configurations';
import { AppLayout } from '../components/AppLayout';
import { AxleConfigurationForm } from '../components/forms/AxleConfigurationForm';
import { PageSizeSelect } from '../components/page-size-select';
import { Input } from '../components/ui/input';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { DEFAULT_PAGE_SIZE } from '../lib/page-size';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { rowFade, rowStagger } from '../lib/motion';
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

export const Route = createFileRoute('/axle-configurations')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'axleConfiguration');
    },
    component: AxleConfigurationsPage,
});

const ALL_TYPES = '__all__';
const numberFormatter = new Intl.NumberFormat('es-CO');

function undefinedOr(value: number | null, format: (n: number) => string) {
    return value === null ? <span className="text-muted-foreground">Sin definir</span> : format(value);
}

function AxleConfigurationsPage() {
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
    const from = total === 0 ? 0 : offset + 1;
    const to = Math.min(offset + pageSize, total);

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
    const pesoLabel = (config: AxleConfiguration) =>
        undefinedOr(config.pesoMaximoKg, (n) => `${numberFormatter.format(n)} kg`);
    const toleranciaLabel = (config: AxleConfiguration) =>
        undefinedOr(config.toleranciaPositivaPct, (n) => `${numberFormatter.format(n)} %`);
    const ejesLabel = (config: AxleConfiguration) => undefinedOr(config.numeroEjes, (n) => String(n));

    const renderStatus = (config: AxleConfiguration) =>
        can('axleConfiguration', 'toggleActive') ? (
            <Badge variant={config.active ? 'default' : 'outline'} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() => toggleActive.mutate({ id: config.id, active: !config.active })}
                >
                    {config.active ? 'Activo' : 'Inactivo'}
                </button>
            </Badge>
        ) : (
            <Badge variant={config.active ? 'default' : 'outline'}>{config.active ? 'Activo' : 'Inactivo'}</Badge>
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

            <div className="flex flex-wrap gap-4">
                <div className="grid w-full max-w-xs gap-2">
                    <Select
                        value={vehicleTypeId}
                        onValueChange={(value) => {
                            setVehicleTypeId(value);
                            setOffset(0);
                        }}
                    >
                        <SelectTrigger id="filter-axle-vehicle-type" aria-label="Filtrar por tipo de vehículo">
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
                <div className="grid w-full max-w-xs gap-2">
                    <Input
                        id="filter-search-axle-configurations"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setOffset(0);
                        }}
                        placeholder="Buscar por designación"
                        aria-label="Buscar configuraciones de ejes"
                    />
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

            {!isPending && (!configurations || configurations.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    {debouncedSearch.trim() || vehicleTypeId !== ALL_TYPES
                        ? 'No hay configuraciones de ejes que coincidan con los filtros.'
                        : 'Todavía no hay configuraciones de ejes.'}
                </p>
            )}

            {!!configurations?.length && (
                <>
                    <RecordCardList>
                        {configurations.map((config) => (
                            <RecordCard
                                key={config.id}
                                title={config.designacion}
                                subtitle={typeName(config)}
                                badge={renderStatus(config)}
                                fields={[
                                    { label: 'Nº de ejes', value: ejesLabel(config) },
                                    { label: 'Peso máximo', value: pesoLabel(config) },
                                    { label: 'Tolerancia', value: toleranciaLabel(config) },
                                ]}
                                actions={renderActions(config)}
                            />
                        ))}
                    </RecordCardList>
                    <DesktopOnly className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Acciones</TableHead>
                                    <TableHead>Tipo de vehículo</TableHead>
                                    <TableHead>Designación</TableHead>
                                    <TableHead>Nº de ejes</TableHead>
                                    <TableHead>Peso máximo (kg)</TableHead>
                                    <TableHead>Tolerancia (%)</TableHead>
                                    <TableHead>Estado</TableHead>
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                {configurations.map((config) => (
                                    <MotionTableRow variants={rowFade} key={config.id}>
                                        <TableCell>{renderActions(config)}</TableCell>
                                        <TableCell>{typeName(config)}</TableCell>
                                        <TableCell className="font-mono text-xs">{config.designacion}</TableCell>
                                        <TableCell>{ejesLabel(config)}</TableCell>
                                        <TableCell>
                                            {undefinedOr(config.pesoMaximoKg, (n) => numberFormatter.format(n))}
                                        </TableCell>
                                        <TableCell>
                                            {undefinedOr(config.toleranciaPositivaPct, (n) => numberFormatter.format(n))}
                                        </TableCell>
                                        <TableCell>{renderStatus(config)}</TableCell>
                                    </MotionTableRow>
                                ))}
                            </MotionTableBody>
                        </Table>
                    </DesktopOnly>
                </>
            )}

            {!!configurations?.length && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                        <span>
                            {from}–{to} de {total}
                        </span>
                        <PageSizeSelect
                            id="axle-configurations-page-size"
                            value={pageSize}
                            onChange={(value) => {
                                setPageSize(value);
                                setOffset(0);
                            }}
                        />
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={offset === 0}
                            onClick={() => setOffset(Math.max(0, offset - pageSize))}
                        >
                            Anterior
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={offset + pageSize >= total}
                            onClick={() => setOffset(offset + pageSize)}
                        >
                            Siguiente
                        </Button>
                    </div>
                </div>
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
