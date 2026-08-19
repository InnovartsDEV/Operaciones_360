import { useMemo, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DisposalSite, FixedRoute, Vehicle } from '@repo/shared';
import { WEEKDAY_CODES } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, Check, Map as MapIcon } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { fixedRoutesQueryKey } from '../components/forms/FixedRouteForm';
import { RouteMapDialog } from '../components/RouteMapDialog';
import { StatStrip } from '../components/StatStrip';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { rowFade, rowStagger } from '../lib/motion';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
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

export const Route = createFileRoute('/fixed-routes')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'fixedRoute');
    },
    component: FixedRoutesPage,
});

function buildPath(vehicleId: string, weekday: string) {
    const params = new URLSearchParams();
    if (vehicleId) params.set('vehicleId', vehicleId);
    if (weekday) params.set('weekday', weekday);
    const qs = params.toString();
    return `/api/fixed-routes${qs ? `?${qs}` : ''}`;
}

function FixedRoutesPage() {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const { can } = usePermissions();
    const [vehicleFilter, setVehicleFilter] = useState('');
    const [weekdayFilter, setWeekdayFilter] = useState('');

    const { data: vehicles } = useQuery({
        queryKey: ['vehicles'] as const,
        queryFn: () => apiClient.get<Vehicle[]>('/api/vehicles'),
    });
    const vehicleById = new Map((vehicles ?? []).map((vehicle) => [vehicle.id, vehicle]));

    const { data: disposalSites } = useQuery({
        queryKey: ['disposal-sites'] as const,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
    });
    const disposalSiteById = new Map((disposalSites ?? []).map((site) => [site.id, site]));

    const {
        data: fixedRoutes,
        isPending,
        error: listError,
    } = useQuery({
        queryKey: [...fixedRoutesQueryKey, vehicleFilter, weekdayFilter],
        queryFn: () => apiClient.get<FixedRoute[]>(buildPath(vehicleFilter, weekdayFilter)),
    });

    const [view, setView] = useState<'table' | 'coverage'>('table');
    const [deleteTarget, setDeleteTarget] = useState<FixedRoute | null>(null);
    const [mapRoute, setMapRoute] = useState<FixedRoute | null>(null);

    const stats = useMemo(() => {
        if (!fixedRoutes) return null;
        return [
            { value: fixedRoutes.length, label: 'Rutas totales' },
            { value: fixedRoutes.filter((r) => r.isActive).length, label: 'Activas' },
            { value: new Set(fixedRoutes.map((r) => r.vehicleId)).size, label: 'Vehículos con ruta' },
        ];
    }, [fixedRoutes]);

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<FixedRoute>(`/api/fixed-routes/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Ruta fija eliminada.');
            await queryClient.invalidateQueries({ queryKey: fixedRoutesQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            apiClient.patch<FixedRoute>(`/api/fixed-routes/${id}/active`, { isActive }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: fixedRoutesQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Rutas fijas' }]}>
            <Tabs value={view} onValueChange={(value) => setView(value as 'table' | 'coverage')} className="contents">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-foreground">Rutas fijas</h1>
                    <div className="flex items-center gap-2">
                        <TabsList variant="line">
                            <TabsTrigger value="table">Tabla</TabsTrigger>
                            <TabsTrigger value="coverage">Cobertura semanal</TabsTrigger>
                        </TabsList>
                        {can('fixedRoute', 'create') && (
                            <Button onClick={() => navigate({ to: '/fixed-routes/new' })}>
                                <Plus />
                                Crear ruta fija
                            </Button>
                        )}
                    </div>
                </div>

                {stats && <StatStrip stats={stats} />}

                <div className="flex flex-wrap gap-2">
                <Select value={vehicleFilter || 'all'} onValueChange={(v) => setVehicleFilter(v === 'all' ? '' : v)}>
                    <SelectTrigger className="w-56">
                        <SelectValue placeholder="Todos los vehículos" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Todos los vehículos</SelectItem>
                        {vehicles?.map((vehicle) => (
                            <SelectItem key={vehicle.id} value={vehicle.id}>
                                {vehicle.plate}
                                {vehicle.name ? ` — ${vehicle.name}` : ''}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select value={weekdayFilter || 'all'} onValueChange={(v) => setWeekdayFilter(v === 'all' ? '' : v)}>
                    <SelectTrigger className="w-40">
                        <SelectValue placeholder="Todos los días" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Todos los días</SelectItem>
                        {WEEKDAY_CODES.map((day) => (
                            <SelectItem key={day} value={day}>
                                {day}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {listError && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(listError as ApiError).message ?? 'No se pudieron cargar las rutas fijas.'}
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

            {!isPending && (!fixedRoutes || fixedRoutes.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay rutas fijas.</p>
            )}

            {!!fixedRoutes?.length && (
                <>
                <TabsContent value="table">
                <div className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Vehículo</TableHead>
                                <TableHead>Destino</TableHead>
                                <TableHead>Días</TableHead>
                                <TableHead>Clientes</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {fixedRoutes.map((route) => {
                                const vehicle = vehicleById.get(route.vehicleId);
                                const disposalSite = route.disposalSiteId
                                    ? disposalSiteById.get(route.disposalSiteId)
                                    : undefined;
                                return (
                                    <MotionTableRow variants={rowFade} key={route.id}>
                                        <TableCell>{route.name ?? '—'}</TableCell>
                                        <TableCell className="font-mono text-xs">
                                            {vehicle ? `${vehicle.plate}${vehicle.name ? ` — ${vehicle.name}` : ''}` : '—'}
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                            {disposalSite?.name ?? '—'}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-wrap gap-1">
                                                {route.weekdays.map((day) => (
                                                    <Badge key={day} variant="outline">
                                                        {day}
                                                    </Badge>
                                                ))}
                                            </div>
                                        </TableCell>
                                        <TableCell>{route.stops.length}</TableCell>
                                        <TableCell>
                                            {can('fixedRoute', 'toggleActive') ? (
                                                <Badge variant={route.isActive ? 'default' : 'outline'} asChild>
                                                    <button
                                                        type="button"
                                                        disabled={toggleActive.isPending}
                                                        onClick={() =>
                                                            toggleActive.mutate({
                                                                id: route.id,
                                                                isActive: !route.isActive,
                                                            })
                                                        }
                                                    >
                                                        {route.isActive ? 'Activa' : 'Inactiva'}
                                                    </button>
                                                </Badge>
                                            ) : (
                                                <Badge variant={route.isActive ? 'default' : 'outline'}>
                                                    {route.isActive ? 'Activa' : 'Inactiva'}
                                                </Badge>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="icon-sm" onClick={() => setMapRoute(route)}>
                                                <MapIcon />
                                                <span className="sr-only">Ver mapa</span>
                                            </Button>
                                            {can('fixedRoute', 'update') && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    onClick={() =>
                                                        navigate({
                                                            to: '/fixed-routes/$fixedRouteId/edit',
                                                            params: { fixedRouteId: route.id },
                                                        })
                                                    }
                                                >
                                                    <Pencil />
                                                    <span className="sr-only">Editar</span>
                                                </Button>
                                            )}
                                            {can('fixedRoute', 'delete') && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    className="text-destructive hover:text-destructive"
                                                    onClick={() => setDeleteTarget(route)}
                                                >
                                                    <Trash2 />
                                                    <span className="sr-only">Eliminar</span>
                                                </Button>
                                            )}
                                        </TableCell>
                                    </MotionTableRow>
                                );
                            })}
                        </MotionTableBody>
                    </Table>
                </div>
                </TabsContent>

                <TabsContent value="coverage">
                    <div className="overflow-x-auto rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Ruta</TableHead>
                                    <TableHead>Vehículo</TableHead>
                                    {WEEKDAY_CODES.map((day) => (
                                        <TableHead key={day} className="text-center">
                                            {day}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                {fixedRoutes.map((route) => {
                                    const vehicle = vehicleById.get(route.vehicleId);
                                    return (
                                        <MotionTableRow variants={rowFade} key={route.id}>
                                            <TableCell>{route.name ?? '—'}</TableCell>
                                            <TableCell className="font-mono text-xs text-muted-foreground">
                                                {vehicle?.plate ?? '—'}
                                            </TableCell>
                                            {WEEKDAY_CODES.map((day) => (
                                                <TableCell key={day} className="text-center">
                                                    {route.weekdays.includes(day) && (
                                                        <Check className="mx-auto size-3.5 text-primary" aria-hidden="true" />
                                                    )}
                                                </TableCell>
                                            ))}
                                        </MotionTableRow>
                                    );
                                })}
                            </MotionTableBody>
                        </Table>
                    </div>
                </TabsContent>
                </>
            )}
            </Tabs>

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name ?? 'esta ruta fija'}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción no se puede deshacer. La programación ya generada se conserva, pero no se
                            generarán nuevos servicios para esta ruta.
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

            <RouteMapDialog fixedRoute={mapRoute} onClose={() => setMapRoute(null)} />
        </AppLayout>
    );
}
