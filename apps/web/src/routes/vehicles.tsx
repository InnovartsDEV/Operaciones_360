import { useDeferredValue, useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Driver, FixedRoute, Vehicle, VehicleAssignment } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, IdCard, Gauge, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../lib/waste-request-catalogs';
import { AppLayout } from '../components/AppLayout';
import {
    VehicleForm,
    VehicleFilters,
    VehicleAssignmentsDialog,
    VehicleAvailabilityDialog,
    VehicleDetailDialog,
    schedulingKeys,
} from '../features/scheduling';
import { DEFAULT_VEHICLE_FILTERS, filterVehicles, hasActiveVehicleFilters } from '../lib/vehicle-filters';
import { summarizeVehicleDocuments, VEHICLE_DOCUMENT_STATUS_CLASS } from '../lib/vehicle-documents';
import { StatStrip } from '../components/StatStrip';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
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
import { useOnlineStatus } from '../hooks/use-online-status';

export const Route = createFileRoute('/vehicles')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'vehicle');
    },
    component: VehiclesPage,
});

function VehiclesPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const {
        data: vehicles,
        isPending,
        error: listError,
    } = useQuery({
        queryKey: schedulingKeys.vehicles(),
        queryFn: () => apiClient.get<Vehicle[]>('/api/vehicles'),
    });

    const { data: fixedRoutes } = useQuery({
        queryKey: schedulingKeys.fixedRoutes(),
        queryFn: () => apiClient.get<FixedRoute[]>('/api/fixed-routes'),
    });

    const { data: drivers } = useQuery({
        queryKey: schedulingKeys.drivers(),
        queryFn: () => apiClient.get<Driver[]>('/api/drivers'),
    });

    const { data: vehicleAssignments } = useQuery({
        queryKey: schedulingKeys.vehicleAssignments(),
        queryFn: () => apiClient.get<VehicleAssignment[]>('/api/vehicle-assignments'),
    });

    const vehicleTypeParams = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const vehicleTypeName = (id: string | null | undefined) =>
        id ? (vehicleTypeParams.data?.find((p) => p.id === id)?.name ?? '—') : '—';

    const [view, setView] = useState<'table' | 'cards'>('table');
    const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
    const [assigningVehicle, setAssigningVehicle] = useState<Vehicle | null>(null);
    const [checkingAvailability, setCheckingAvailability] = useState<Vehicle | null>(null);
    const [detailVehicle, setDetailVehicle] = useState<Vehicle | null>(null);
    const [filters, setFilters] = useState(DEFAULT_VEHICLE_FILTERS);
    const deferredFilters = useDeferredValue(filters);

    const filteredVehicles = useMemo(
        () => filterVehicles(vehicles ?? [], deferredFilters),
        [vehicles, deferredFilters],
    );

    const assignmentsByVehicle = useMemo(() => {
        const map = new Map<string, VehicleAssignment[]>();
        for (const assignment of vehicleAssignments ?? []) {
            const list = map.get(assignment.vehicleId) ?? [];
            list.push(assignment);
            map.set(assignment.vehicleId, list);
        }
        return map;
    }, [vehicleAssignments]);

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
            { value: vehicles.length, label: 'Vehículos totales' },
            { value: vehicles.filter((v) => v.isActive).length, label: 'Activos' },
            { value: routesByVehicle.size, label: 'Con ruta asignada' },
        ];
    }, [vehicles, routesByVehicle]);

    function startCreate() {
        setEditingVehicle(null);
        setShowForm(true);
    }

    function startEdit(vehicle: Vehicle) {
        setEditingVehicle(vehicle);
        setShowForm(true);
    }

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

    const renderVehicleStatus = (vehicle: Vehicle) =>
        can('vehicle', 'toggleActive') ? (
            <Badge variant={vehicle.isActive ? 'default' : 'outline'} asChild>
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
            <Badge variant={vehicle.isActive ? 'default' : 'outline'}>
                {vehicle.isActive ? 'Activo' : 'Inactivo'}
            </Badge>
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

    const renderVehicleActions = (vehicle: Vehicle) => (
        <>
            <Button variant="ghost" size="icon-sm" onClick={() => setDetailVehicle(vehicle)}>
                <FileText />
                <span className="sr-only">Detalle y documentos</span>
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={() => setCheckingAvailability(vehicle)}>
                <Gauge />
                <span className="sr-only">Disponibilidad</span>
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={() => setAssigningVehicle(vehicle)}>
                <IdCard />
                <span className="sr-only">Conductores asignados</span>
            </Button>
            {can('vehicle', 'update') && (
                <Button variant="ghost" size="icon-sm" onClick={() => startEdit(vehicle)}>
                    <Pencil />
                    <span className="sr-only">Editar</span>
                </Button>
            )}
            {can('vehicle', 'delete') && (
                <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDeleteTarget(vehicle)}
                >
                    <Trash2 />
                    <span className="sr-only">Eliminar</span>
                </Button>
            )}
        </>
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Vehículos' }]}>
            <Tabs value={view} onValueChange={(value) => setView(value as 'table' | 'cards')} className="contents">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-foreground">Vehículos</h1>
                    <div className="flex flex-wrap items-center gap-2">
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
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    </OfflineOrSkeleton>
                )}

                {!isPending && (!vehicles || vehicles.length === 0) && (
                    <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay vehículos.</p>
                )}

                {!!vehicles?.length && (
                    <VehicleFilters
                        filters={filters}
                        onChange={setFilters}
                        vehicleTypes={vehicleTypeParams.data ?? []}
                        shownCount={filteredVehicles.length}
                        totalCount={vehicles.length}
                    />
                )}

                {!!vehicles?.length && filteredVehicles.length === 0 && hasActiveVehicleFilters(deferredFilters) && (
                    <div className="flex flex-col items-center gap-3 py-8">
                        <p className="text-sm text-muted-foreground">Ningún vehículo coincide con los filtros.</p>
                        <Button type="button" variant="outline" onClick={() => setFilters(DEFAULT_VEHICLE_FILTERS)}>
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
                                        title={<span className="font-mono">{vehicle.plate}</span>}
                                        subtitle={vehicle.name ?? undefined}
                                        badge={renderVehicleStatus(vehicle)}
                                        fields={[
                                            { label: 'Tipo', value: vehicleTypeName(vehicle.vehicleTypeId) },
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
                                            <TableHead>Placa</TableHead>
                                            <TableHead>Nombre</TableHead>
                                            <TableHead>Tipo</TableHead>
                                            <TableHead>Documentos</TableHead>
                                            <TableHead>Estado</TableHead>
                                            <TableHead className="text-right">Acciones</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                        {filteredVehicles.map((vehicle) => (
                                            <MotionTableRow variants={rowFade} key={vehicle.id}>
                                                <TableCell className="font-mono text-xs">{vehicle.plate}</TableCell>
                                                <TableCell>{vehicle.name ?? '—'}</TableCell>
                                                <TableCell>{vehicleTypeName(vehicle.vehicleTypeId)}</TableCell>
                                                <TableCell>{renderDocumentsSummary(vehicle)}</TableCell>
                                                <TableCell>{renderVehicleStatus(vehicle)}</TableCell>
                                                <TableCell className="text-right">{renderVehicleActions(vehicle)}</TableCell>
                                            </MotionTableRow>
                                        ))}
                                    </MotionTableBody>
                                </Table>
                            </DesktopOnly>
                        </TabsContent>

                        <TabsContent value="cards" className="flex flex-wrap gap-3">
                            {filteredVehicles.map((vehicle) => {
                                const routes = routesByVehicle.get(vehicle.id) ?? [];
                                const assignedCount = assignmentsByVehicle.get(vehicle.id)?.length ?? 0;
                                const docSummary = summarizeVehicleDocuments(vehicle.documents);
                                return (
                                    <Card key={vehicle.id} size="sm" className="w-full sm:w-72">
                                        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
                                            <div className="min-w-0">
                                                <CardTitle className="font-mono">{vehicle.plate}</CardTitle>
                                                {vehicle.name && <CardDescription>{vehicle.name}</CardDescription>}
                                                {vehicle.vehicleTypeId && (
                                                    <CardDescription>{vehicleTypeName(vehicle.vehicleTypeId)}</CardDescription>
                                                )}
                                            </div>
                                            <Badge variant={vehicle.isActive ? 'default' : 'outline'} className="shrink-0">
                                                {vehicle.isActive ? 'Activo' : 'Inactivo'}
                                            </Badge>
                                        </CardHeader>
                                        <CardContent className="flex flex-col gap-1.5">
                                            {routes.length === 0 && (
                                                <p className="text-xs text-muted-foreground">Sin rutas asignadas</p>
                                            )}
                                            {routes.map((route) => (
                                                <div
                                                    key={route.id}
                                                    className="flex items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-1.5"
                                                >
                                                    <span className="truncate text-sm text-foreground">
                                                        {route.name ?? 'Ruta sin nombre'}
                                                    </span>
                                                    <span className="shrink-0 text-xs text-muted-foreground">
                                                        {route.weekdays.join(' · ')}
                                                    </span>
                                                </div>
                                            ))}
                                            <div className="mt-1 flex flex-wrap gap-2">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => setAssigningVehicle(vehicle)}
                                                >
                                                    <IdCard />
                                                    {assignedCount === 0
                                                        ? 'Sin conductores'
                                                        : `${assignedCount} ${assignedCount === 1 ? 'conductor' : 'conductores'}`}
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => setCheckingAvailability(vehicle)}
                                                >
                                                    <Gauge />
                                                    Disponibilidad
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => setDetailVehicle(vehicle)}
                                                >
                                                    <FileText />
                                                    Documentos
                                                    <span
                                                        className={`ml-0.5 inline-flex h-4 items-center rounded-full px-1.5 text-[10px] font-semibold ${VEHICLE_DOCUMENT_STATUS_CLASS[docSummary.status]}`}
                                                    >
                                                        {docSummary.label}
                                                    </span>
                                                </Button>
                                            </div>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </TabsContent>
                    </>
                )}
            </Tabs>

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.plate}?</AlertDialogTitle>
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
                    vehicleTypeName={vehicleTypeName(detailVehicle.vehicleTypeId)}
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
