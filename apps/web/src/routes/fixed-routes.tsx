import { useMemo, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DisposalSite, FixedRoute, Vehicle } from '@repo/shared';
import { WEEKDAY_CODES } from '@repo/shared';
import { Plus, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { FixedRoutesMap, FixedRouteCard, routeColor, routeStrokeClass, schedulingKeys } from '../features/scheduling';
import { StatStrip } from '../components/StatStrip';
import { Button } from '../components/ui/button';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogFooter,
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
    const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<FixedRoute | null>(null);

    const { data: vehicles } = useQuery({
        queryKey: schedulingKeys.vehicles(),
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
        queryKey: [...schedulingKeys.fixedRoutes(), vehicleFilter, weekdayFilter],
        queryFn: () => apiClient.get<FixedRoute[]>(buildPath(vehicleFilter, weekdayFilter)),
    });

    const colorByRouteId = useMemo(() => {
        const map = new Map<string, string>();
        (fixedRoutes ?? []).forEach((route, index) => map.set(route.id, routeColor(index)));
        return map;
    }, [fixedRoutes]);

    const strokeClassByRouteId = useMemo(() => {
        const map = new Map<string, string>();
        (fixedRoutes ?? []).forEach((route, index) => map.set(route.id, routeStrokeClass(index)));
        return map;
    }, [fixedRoutes]);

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
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.fixedRoutes() });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            apiClient.patch<FixedRoute>(`/api/fixed-routes/${id}/active`, { isActive }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.fixedRoutes() });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Rutas fijas' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Rutas fijas</h1>
                {can('fixedRoute', 'create') && (
                    <Button onClick={() => navigate({ to: '/fixed-routes/new' })}>
                        <Plus />
                        Crear ruta fija
                    </Button>
                )}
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
                <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[22rem_1fr]">
                    <div className="flex max-h-[36rem] flex-col gap-2 overflow-y-auto pr-1 lg:max-h-[42rem]">
                        {fixedRoutes.map((route) => (
                            <FixedRouteCard
                                key={route.id}
                                route={route}
                                color={colorByRouteId.get(route.id) ?? '#f97316'}
                                vehicle={vehicleById.get(route.vehicleId)}
                                disposalSite={route.disposalSiteId ? disposalSiteById.get(route.disposalSiteId) : undefined}
                                isSelected={selectedRouteId === route.id}
                                onSelect={() => setSelectedRouteId(selectedRouteId === route.id ? null : route.id)}
                                canToggleActive={can('fixedRoute', 'toggleActive')}
                                onToggleActive={() =>
                                    toggleActive.mutate({ id: route.id, isActive: !route.isActive })
                                }
                                canUpdate={can('fixedRoute', 'update')}
                                onEdit={() =>
                                    navigate({ to: '/fixed-routes/$fixedRouteId/edit', params: { fixedRouteId: route.id } })
                                }
                                canDelete={can('fixedRoute', 'delete')}
                                onDelete={() => setDeleteTarget(route)}
                            />
                        ))}
                    </div>
                    <div className="min-h-96 lg:h-[42rem]">
                        <FixedRoutesMap
                            routes={fixedRoutes}
                            colorByRouteId={colorByRouteId}
                            strokeClassByRouteId={strokeClassByRouteId}
                            disposalSiteById={disposalSiteById}
                            selectedRouteId={selectedRouteId}
                        />
                    </div>
                </div>
            )}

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
        </AppLayout>
    );
}
