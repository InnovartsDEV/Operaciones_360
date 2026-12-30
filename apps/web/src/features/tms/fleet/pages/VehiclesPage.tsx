import { statusBadgeClass } from '@/lib/tone-colors';
import { EmptyState } from '@/components/empty-state';
import { vehicleLabel, vehicleNeedsTare, type ClientFleetVehicle, type Driver, type FleetOwnerFilter, type FixedRoute, type Vehicle, type VehicleAssignment } from '@repo/shared';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, AlertCircle, IdCard, Gauge, FileText, Truck, CheckCircle, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../../../../lib/waste-request-catalogs';
import { AppLayout } from '../../../../components/AppLayout';
import { VehicleForm, VehicleFilters, VehicleCard, VehicleCardsPagination, VehicleTypeSummary, VehicleAssignmentsDialog, VehicleAvailabilityDialog, VehicleDetailDialog, schedulingKeys } from '../../scheduling';
import { DEFAULT_VEHICLE_FILTERS, filterVehicles, hasActiveVehicleFilters } from '../lib/vehicle-filters';
import { summarizeVehicleDocuments, VEHICLE_DOCUMENT_STATUS_CLASS } from '../lib/vehicle-documents';
import { DEFAULT_VEHICLE_PAGE_SIZE, DEFAULT_VEHICLE_SORT, countVehiclesByType, paginate, sortVehicles, type VehicleSortKey } from '../lib/vehicle-cards';
import { ClientFleetBadge, FleetOwnerSelect } from '../../../../components/client-fleet/FleetOwnerSelect';
import { ClientVehicleForm } from '../../../../components/client-fleet/ClientVehicleForm';
import { useClientFleetCatalogs } from '../../../../components/client-fleet/client-fleet-api';
import { StatStrip } from '../../../../components/StatStrip';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../../../../components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';
import { MotionTableBody, MotionTableRow } from '../../../../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { rowFade, rowStagger } from '../../../../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const NO_ROUTES: FixedRoute[] = [];

function toClientFleetVehicle(vehicle: Vehicle): ClientFleetVehicle {
    return {
        id: vehicle.id,
        clientId: vehicle.clientId as string,
        plate: vehicleLabel(vehicle),
        name: vehicle.name,
        vehicleTypeId: vehicle.vehicleTypeId,
        vehicleTypeName: null,
        axleConfigurationId: vehicle.axleConfigurationId,
        axleConfigurationName: vehicle.axleConfiguration?.designacion ?? null,
        codigoRunt: vehicle.codigoRunt,
        requiresExitWeighing: vehicle.requiresExitWeighing,
        tareWeight: vehicle.tareWeight,
        isActive: vehicle.isActive,
        createdAt: vehicle.createdAt,
    };
}



export function VehiclesPage() {
    const queryClient = useQueryClient();
    const { can, hasModule } = usePermissions();
    const weighingEnabled = hasModule('WEIGHING');
    const isOnline = useOnlineStatus();
    const [owner, setOwner] = useState<FleetOwnerFilter>('own');
    const {
        data: vehicles,
        isPending,
        error: listError,
    } = useQuery({
        queryKey: schedulingKeys.vehiclesByOwner(owner),
        queryFn: () => apiClient.get<Vehicle[]>(`/api/vehicles?owner=${owner}`),
    });

    const { data: fixedRoutes } = useQuery({
        queryKey: schedulingKeys.fixedRoutes(),
        queryFn: () => apiClient.get<FixedRoute[]>('/api/route-templates'),
    });

    const { data: drivers } = useQuery({
        queryKey: schedulingKeys.drivers(),
        queryFn: () => apiClient.get<Driver[]>('/api/drivers'),
    });

    const { data: vehicleAssignments } = useQuery({
        queryKey: schedulingKeys.vehicleAssignments(),
        queryFn: () => apiClient.get<VehicleAssignment[]>('/api/vehicle-assignments'),
    });

    const vehicleTypeList = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType, {
        includeInactive: true,
    }).data;
    const vehicleTypeName = useCallback(
        (id: string | null | undefined) =>
            id ? (vehicleTypeList?.find((type) => type.id === id)?.name ?? '—') : '—',
        [vehicleTypeList],
    );
    const vehicleTypeLabel = useCallback(
        (vehicle: Vehicle) => {
            const name = vehicleTypeName(vehicle.vehicleTypeId);
            const designacion = weighingEnabled ? vehicle.axleConfiguration?.designacion : null;
            return designacion && name !== '—' ? `${name} · ${designacion}` : name;
        },
        [vehicleTypeName, weighingEnabled],
    );

    const [view, setView] = useState<'table' | 'cards'>('table');
    const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [editingClientVehicle, setEditingClientVehicle] = useState<Vehicle | null>(null);
    const clientFleetCatalogs = useClientFleetCatalogs('/api/orders/catalogs', editingClientVehicle !== null);
    const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
    const [assigningVehicle, setAssigningVehicle] = useState<Vehicle | null>(null);
    const [checkingAvailability, setCheckingAvailability] = useState<Vehicle | null>(null);
    const [detailVehicle, setDetailVehicle] = useState<Vehicle | null>(null);
    const [filters, setFilters] = useState(DEFAULT_VEHICLE_FILTERS);
    const deferredFilters = useDeferredValue(filters);
    const [sortKey, setSortKey] = useState<VehicleSortKey>(DEFAULT_VEHICLE_SORT);
    const [pageIndex, setPageIndex] = useState(0);
    const [pageSize, setPageSize] = useState(DEFAULT_VEHICLE_PAGE_SIZE);

    const filteredVehicles = useMemo(
        () => filterVehicles(vehicles ?? [], deferredFilters),
        [vehicles, deferredFilters],
    );

    const sortedVehicles = useMemo(
        () => sortVehicles(filteredVehicles, sortKey, vehicleTypeName),
        [filteredVehicles, sortKey, vehicleTypeName],
    );

    const vehiclePage = useMemo(
        () => paginate(sortedVehicles, pageIndex, pageSize),
        [sortedVehicles, pageIndex, pageSize],
    );

    const typeCounts = useMemo(() => countVehiclesByType(vehicles ?? []), [vehicles]);

    const handleFiltersChange = useCallback((next: typeof DEFAULT_VEHICLE_FILTERS) => {
        setFilters(next);
        setPageIndex(0);
    }, []);

    const handleSortChange = useCallback((next: VehicleSortKey) => {
        setSortKey(next);
        setPageIndex(0);
    }, []);

    const handlePageSizeChange = useCallback((next: number) => {
        setPageSize(next);
        setPageIndex(0);
    }, []);

    const handleTypeSelect = useCallback((typeId: string | null) => {
        setFilters((current) => ({ ...current, typeId: typeId ?? DEFAULT_VEHICLE_FILTERS.typeId }));
        setPageIndex(0);
    }, []);

    const routesByVehicle = useMemo(() => {
        const map = new Map<string, FixedRoute[]>();
        for (const route of fixedRoutes ?? []) {
            const list = map.get(route.vehicleId) ?? [];
            list.push(route);
            map.set(route.vehicleId, list);
        }
        return map;
    }, [fixedRoutes]);

    const stats = useMemo(() => {
        if (!vehicles) return null;
        return [
            { value: vehicles.length, label: 'Vehículos totales', icon: <Truck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> },
            { value: vehicles.filter((v) => v.isActive).length, label: 'Activos', icon: <CheckCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> },
            { value: routesByVehicle.size, label: 'Con ruta asignada', icon: <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> },
        ];
    }, [vehicles, routesByVehicle]);

    function startCreate() {
        setEditingVehicle(null);
        setShowForm(true);
    }

    const startEdit = useCallback((vehicle: Vehicle) => {
        if (vehicle.clientId) {
            setEditingClientVehicle(vehicle);
            return;
        }
        setEditingVehicle(vehicle);
        setShowForm(true);
    }, []);

    const openDetail = useCallback((vehicle: Vehicle) => setDetailVehicle(vehicle), []);
    const openAvailability = useCallback((vehicle: Vehicle) => setCheckingAvailability(vehicle), []);
    const openAssignments = useCallback((vehicle: Vehicle) => setAssigningVehicle(vehicle), []);
    const openDelete = useCallback((vehicle: Vehicle) => setDeleteTarget(vehicle), []);

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<Vehicle>(`/api/vehicles/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Vehículo eliminado.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.vehicles() });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            apiClient.patch<Vehicle>(`/api/vehicles/${id}/active`, { isActive }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.vehicles() });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const { mutate: mutateToggleActive } = toggleActive;
    const handleToggleActive = useCallback(
        (vehicle: Vehicle) => mutateToggleActive({ id: vehicle.id, isActive: !vehicle.isActive }),
        [mutateToggleActive],
    );
    const togglingId = toggleActive.isPending ? toggleActive.variables?.id : undefined;
    const canToggleActive = can('vehicle', 'toggleActive');
    const canUpdate = can('vehicle', 'update');
    const canDelete = can('vehicle', 'delete');
    const canEditClientVehicle = can('client', 'update');

    const renderVehicleStatus = (vehicle: Vehicle) =>
        can('vehicle', 'toggleActive') ? (
            <Badge variant="outline" className={statusBadgeClass(vehicle.isActive)} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() =>
                        toggleActive.mutate({
                            id: vehicle.id,
                            isActive: !vehicle.isActive,
                        })
                    }
                >
                    {vehicle.isActive ? 'Activo' : 'Inactivo'}
                </button>
            </Badge>
        ) : (
            <Badge variant="outline" className={statusBadgeClass(vehicle.isActive)}>
                {vehicle.isActive ? 'Activo' : 'Inactivo'}
            </Badge>
        );

    const renderWeighingMode = (vehicle: Vehicle) => (
        <span className="flex flex-wrap items-center gap-1">
            {vehicle.requiresExitWeighing ? (
                <span className="text-sm text-foreground">Entrada y salida</span>
            ) : (
                <Badge variant="outline">Sin pesaje de salida</Badge>
            )}
            {vehicle.kind === 'VEHICLE' && vehicleNeedsTare(vehicle) && <Badge variant="destructive">Falta tara</Badge>}
        </span>
    );

    const renderDocumentsSummary = (vehicle: Vehicle) => {
        const summary = summarizeVehicleDocuments(vehicle.documents);
        return (
            <Badge asChild className={VEHICLE_DOCUMENT_STATUS_CLASS[summary.status]}>
                <button type="button" onClick={() => setDetailVehicle(vehicle)}>
                    {summary.label}
                </button>
            </Badge>
        );
    };

    const renderVehicleActions = (vehicle: Vehicle) =>
        vehicle.clientId ? (
            <RowActions
                label="Acciones del vehículo"
                items={[
                    {
                        label: 'Detalle y documentos',
                        icon: FileText,
                        onSelect: () => setDetailVehicle(vehicle),
                    },
                    ...(canEditClientVehicle
                        ? [
                            {
                                label: weighingEnabled ? 'Editar tara y pesaje' : 'Editar',
                                icon: Pencil,
                                onSelect: () => startEdit(vehicle),
                            },
                        ]
                        : []),
                ]}
            />
        ) : (
            <RowActions
                label="Acciones del vehículo"
                items={[
                    {
                        label: 'Detalle y documentos',
                        icon: FileText,
                        onSelect: () => setDetailVehicle(vehicle),
                    },
                    {
                        label: 'Disponibilidad',
                        icon: Gauge,
                        onSelect: () => setCheckingAvailability(vehicle),
                    },
                    {
                        label: 'Conductores asignados',
                        icon: IdCard,
                        onSelect: () => setAssigningVehicle(vehicle),
                    },
                    ...(can('vehicle', 'update')
                        ? [
                            {
                                label: 'Editar',
                                icon: Pencil,
                                onSelect: () => startEdit(vehicle),
                            },
                        ]
                        : []),
                    ...(can('vehicle', 'delete')
                        ? [
                            {
                                label: 'Eliminar',
                                icon: Trash2,
                                destructive: true,
                                onSelect: () => setDeleteTarget(vehicle),
                            },
                        ]
                        : []),
                ]}
            />
        );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Vehículos' }]}>
            <Tabs value={view} onValueChange={(value) => setView(value as 'table' | 'cards')} className="contents">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-foreground">Vehículos</h1>
                    <div className="flex flex-wrap items-center gap-2">
                        <FleetOwnerSelect
                            value={owner}
                            onChange={(next) => {
                                setOwner(next);
                                setPageIndex(0);
                            }}
                        />
                        <TabsList variant="line" className="hidden md:inline-flex">
                            <TabsTrigger value="table">Tabla</TabsTrigger>
                            <TabsTrigger value="cards">Tarjetas</TabsTrigger>
                        </TabsList>
                        {can('vehicle', 'create') && (
                            <Button disabled={!isOnline} onClick={startCreate}>
                                <Plus />
                                Crear vehículo
                            </Button>
                        )}
                    </div>
                </div>

                {stats && <StatStrip stats={stats} />}

                <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                    <ResponsiveDialogContent size="form">
                        <VehicleForm vehicle={editingVehicle ?? undefined} onDone={() => setShowForm(false)} />
                    </ResponsiveDialogContent>
                </ResponsiveDialog>

                <ResponsiveDialog
                    open={editingClientVehicle !== null}
                    onOpenChange={(open) => !open && setEditingClientVehicle(null)}
                >
                    <ResponsiveDialogContent size="form">
                        {editingClientVehicle?.clientId && (
                            <ClientVehicleForm
                                basePath={`/api/clients/${editingClientVehicle.clientId}/fleet`}
                                vehicle={toClientFleetVehicle(editingClientVehicle)}
                                catalogs={clientFleetCatalogs.data}
                                internal
                                onDone={(saved) => {
                                    setEditingClientVehicle(null);
                                    if (saved) void queryClient.invalidateQueries({ queryKey: schedulingKeys.vehicles() });
                                }}
                            />
                        )}
                    </ResponsiveDialogContent>
                </ResponsiveDialog>

                {listError && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(listError as ApiError).message ?? 'No se pudieron cargar los vehículos.'}
                        </AlertDescription>
                    </Alert>
                )}

                {isPending && (
                    <OfflineOrSkeleton>
                        {view === 'cards' ? (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                                {Array.from({ length: 8 }, (_, index) => (
                                    <Skeleton key={index} className="h-32 w-full rounded-xl" />
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col gap-2">
                                <Skeleton className="h-10 w-full" />
                                <Skeleton className="h-10 w-full" />
                                <Skeleton className="h-10 w-full" />
                            </div>
                        )}
                    </OfflineOrSkeleton>
                )}

                {!isPending && (!vehicles || vehicles.length === 0) && (
                    <EmptyState
                        title="Todavía no hay vehículos"
                        description="Registra tu primer vehículo para programar servicios."
                    />
                )}

                {!!vehicles?.length && (
                    <VehicleFilters
                        filters={filters}
                        onChange={handleFiltersChange}
                        vehicleTypes={vehicleTypeList?.filter((type) => type.active) ?? []}
                        shownCount={filteredVehicles.length}
                        totalCount={vehicles.length}
                        sortKey={view === 'cards' ? sortKey : undefined}
                        onSortChange={view === 'cards' ? handleSortChange : undefined}
                    />
                )}

                {!!vehicles?.length && filteredVehicles.length === 0 && hasActiveVehicleFilters(deferredFilters) && (
                    <div className="flex flex-col items-center gap-3 py-8">
                        <p className="text-sm text-muted-foreground">Ningún vehículo coincide con los filtros.</p>
                        <Button type="button" variant="outline" onClick={() => handleFiltersChange(DEFAULT_VEHICLE_FILTERS)}>
                            Limpiar filtros
                        </Button>
                    </div>
                )}

                {filteredVehicles.length > 0 && (
                    <>
                        <TabsContent value="table">
                            <RecordCardList>
                                {filteredVehicles.map((vehicle) => (
                                    <RecordCard
                                        key={vehicle.id}
                                        title={<span className="font-mono">{vehicleLabel(vehicle)}</span>}
                                        subtitle={
                                            vehicle.clientId ? (
                                                <ClientFleetBadge clientName={vehicle.clientName} />
                                            ) : (
                                                (vehicle.name ?? undefined)
                                            )
                                        }
                                        badge={renderVehicleStatus(vehicle)}
                                        fields={[
                                            { label: 'Tipo', value: vehicleTypeLabel(vehicle) },
                                            { label: 'Pesaje', value: renderWeighingMode(vehicle) },
                                            { label: 'Documentos', value: renderDocumentsSummary(vehicle) },
                                        ]}
                                        actions={renderVehicleActions(vehicle)}
                                    />
                                ))}
                            </RecordCardList>
                            <DesktopOnly className="rounded-lg border border-border">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Acciones</TableHead>
                                            <TableHead>Placa</TableHead>
                                            <TableHead>Nombre</TableHead>
                                            <TableHead>Tipo</TableHead>
                                            {weighingEnabled && <TableHead>Pesaje</TableHead>}
                                            <TableHead>Documentos</TableHead>
                                            <TableHead>Estado</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                        {filteredVehicles.map((vehicle) => (
                                            <MotionTableRow variants={rowFade} key={vehicle.id}>
                                                <TableCell>{renderVehicleActions(vehicle)}</TableCell>
                                                <TableCell className="font-mono text-xs">{vehicleLabel(vehicle)}</TableCell>
                                                <TableCell>
                                                    {vehicle.clientId ? (
                                                        <ClientFleetBadge clientName={vehicle.clientName} />
                                                    ) : (
                                                        (vehicle.name ?? '—')
                                                    )}
                                                </TableCell>
                                                <TableCell>{vehicleTypeLabel(vehicle)}</TableCell>
                                                {weighingEnabled && <TableCell>{renderWeighingMode(vehicle)}</TableCell>}
                                                <TableCell>{renderDocumentsSummary(vehicle)}</TableCell>
                                                <TableCell>{renderVehicleStatus(vehicle)}</TableCell>
                                            </MotionTableRow>
                                        ))}
                                    </MotionTableBody>
                                </Table>
                            </DesktopOnly>
                        </TabsContent>

                        <TabsContent value="cards" className="flex flex-col gap-4">
                            <VehicleTypeSummary
                                counts={typeCounts}
                                typeName={vehicleTypeName}
                                selectedTypeId={filters.typeId}
                                onSelect={handleTypeSelect}
                            />
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                                {vehiclePage.items.map((vehicle) => (
                                    <VehicleCard
                                        key={vehicle.id}
                                        vehicle={vehicle}
                                        routes={routesByVehicle.get(vehicle.id) ?? NO_ROUTES}
                                        typeName={vehicleTypeLabel(vehicle)}
                                        weighingEnabled={weighingEnabled}
                                        canToggleActive={canToggleActive}
                                        canUpdate={vehicle.clientId ? canEditClientVehicle : canUpdate}
                                        canDelete={canDelete && !vehicle.clientId}
                                        togglePending={togglingId === vehicle.id}
                                        onToggleActive={handleToggleActive}
                                        onDetail={openDetail}
                                        onAvailability={openAvailability}
                                        onAssign={openAssignments}
                                        onEdit={startEdit}
                                        onDelete={openDelete}
                                    />
                                ))}
                            </div>
                            <VehicleCardsPagination
                                page={vehiclePage}
                                pageSize={pageSize}
                                fleetTotal={vehicles?.length ?? 0}
                                filtersActive={hasActiveVehicleFilters(deferredFilters)}
                                onPageChange={setPageIndex}
                                onPageSizeChange={handlePageSizeChange}
                            />
                        </TabsContent>
                    </>
                )}
            </Tabs>

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {(deleteTarget ? vehicleLabel(deleteTarget) : "")}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción no se puede deshacer.
                        </AlertDialogDescription>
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

            {assigningVehicle && (
                <VehicleAssignmentsDialog
                    vehicle={assigningVehicle}
                    assignments={vehicleAssignments ?? []}
                    drivers={drivers}
                    onClose={() => setAssigningVehicle(null)}
                />
            )}

            {detailVehicle && (
                <VehicleDetailDialog
                    vehicle={detailVehicle}
                    vehicleTypeName={vehicleTypeLabel(detailVehicle)}
                    canManageDocuments={can('vehicle', 'update')}
                    onClose={() => setDetailVehicle(null)}
                />
            )}

            {checkingAvailability && (
                <VehicleAvailabilityDialog
                    vehicle={checkingAvailability}
                    onClose={() => setCheckingAvailability(null)}
                />
            )}
        </AppLayout>
    );
}
