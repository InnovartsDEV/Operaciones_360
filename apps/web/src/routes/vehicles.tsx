import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Driver, FixedRoute, Vehicle, VehicleAssignment } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, IdCard, Gauge } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../lib/waste-request-catalogs';
import { AppLayout } from '../components/AppLayout';
import {
    VehicleForm,
    VehicleAssignmentsDialog,
    VehicleAvailabilityDialog,
    schedulingKeys,
} from '../features/scheduling';
import { StatStrip } from '../components/StatStrip';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { rowFade, rowStagger } from '../lib/motion';
import { Dialog, DialogContent } from '../components/ui/dialog';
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

export const Route = createFileRoute('/vehicles')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'vehicle');
    },
    component: VehiclesPage,
});

function VehiclesPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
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

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Vehículos' }]}>
            <Tabs value={view} onValueChange={(value) => setView(value as 'table' | 'cards')} className="contents">
                <div className="flex items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-foreground">Vehículos</h1>
                    <div className="flex items-center gap-2">
                        <TabsList variant="line">
                            <TabsTrigger value="table">Tabla</TabsTrigger>
                            <TabsTrigger value="cards">Tarjetas</TabsTrigger>
                        </TabsList>
                        {can('vehicle', 'create') && (
                            <Button onClick={startCreate}>
                                <Plus />
                                Crear vehículo
                            </Button>
                        )}
                    </div>
                </div>

                {stats && <StatStrip stats={stats} />}

                <Dialog open={showForm} onOpenChange={setShowForm}>
                    <DialogContent className="sm:max-w-lg">
                        <VehicleForm vehicle={editingVehicle ?? undefined} onDone={() => setShowForm(false)} />
                    </DialogContent>
                </Dialog>

                {listError && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(listError as ApiError).message ?? 'No se pudieron cargar los vehículos.'}
                        </AlertDescription>
                    </Alert>
                )}

                {isPending && (
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                )}

                {!isPending && (!vehicles || vehicles.length === 0) && (
                    <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay vehículos.</p>
                )}

                {!!vehicles?.length && (
                    <>
                        <TabsContent value="table">
                            <div className="rounded-lg border border-border">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Placa</TableHead>
                                            <TableHead>Nombre</TableHead>
                                            <TableHead>Tipo</TableHead>
                                            <TableHead>Estado</TableHead>
                                            <TableHead className="text-right">Acciones</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                        {vehicles.map((vehicle) => (
                                            <MotionTableRow variants={rowFade} key={vehicle.id}>
                                                <TableCell className="font-mono text-xs">{vehicle.plate}</TableCell>
                                                <TableCell>{vehicle.name ?? '—'}</TableCell>
                                                <TableCell>{vehicleTypeName(vehicle.vehicleTypeId)}</TableCell>
                                                <TableCell>
                                                    {can('vehicle', 'toggleActive') ? (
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
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon-sm"
                                                        onClick={() => setCheckingAvailability(vehicle)}
                                                    >
                                                        <Gauge />
                                                        <span className="sr-only">Disponibilidad</span>
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon-sm"
                                                        onClick={() => setAssigningVehicle(vehicle)}
                                                    >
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
                                                </TableCell>
                                            </MotionTableRow>
                                        ))}
                                    </MotionTableBody>
                                </Table>
                            </div>
                        </TabsContent>

                        <TabsContent value="cards" className="flex flex-wrap gap-3">
                            {vehicles.map((vehicle) => {
                                const routes = routesByVehicle.get(vehicle.id) ?? [];
                                const assignedCount = assignmentsByVehicle.get(vehicle.id)?.length ?? 0;
                                return (
                                    <Card key={vehicle.id} size="sm" className="w-72">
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

            {checkingAvailability && (
                <VehicleAvailabilityDialog
                    vehicle={checkingAvailability}
                    onClose={() => setCheckingAvailability(null)}
                />
            )}
        </AppLayout>
    );
}
