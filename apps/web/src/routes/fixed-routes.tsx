import { bogotaNow } from '@/lib/date-time';
import { vehicleLabel } from '@repo/shared';
import { Suspense, lazy, useMemo, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DisposalSite, FixedRoute, Vehicle } from '@repo/shared';
import { WEEKDAY_CODES } from '@repo/shared';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Plus, AlertCircle, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError, isOfflineError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { useOnlineStatus } from '../hooks/use-online-status';
import { OfflineEmptyState } from '../components/pwa/OfflineEmptyState';
import { AppLayout } from '../components/AppLayout';
const FixedRoutesMap = lazy(() =>
    import('../features/tms/scheduling/components/FixedRoutesMap').then((m) => ({ default: m.FixedRoutesMap })),
);
import {
    FixedRouteCard,
    FixedRouteForm,
    routeColor,
    routeStrokeClass,
    schedulingKeys,
    schedulingMutationKeys,
    type ToggleFixedRouteActiveVariables,
    usePlannedRoute,
    useDrivers,
} from '../features/tms/scheduling';
import { StatStrip } from '../components/StatStrip';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { ResponsiveDialog, ResponsiveDialogContent } from '../components/responsive-dialog';
import { DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Checkbox } from '../components/ui/checkbox';
import { Label } from '../components/ui/label';
import { DatePicker } from '../components/ui/date-picker';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { useClientFinalDestinations } from '../features/tms/scheduling/integration/client-final-destination';
import { useDebouncedValue } from '../hooks/use-debounced-value';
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

function buildPath(vehicleId: string, weekday: string, driverId: string, search: string) {
    const params = new URLSearchParams();
    if (vehicleId) params.set('vehicleId', vehicleId);
    if (weekday) params.set('weekday', weekday);
    if (driverId) params.set('driverId', driverId);
    if (search) params.set('search', search);
    const qs = params.toString();
    return `/api/route-templates${qs ? `?${qs}` : ''}`;
}

function FixedRoutesPage() {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const [vehicleFilter, setVehicleFilter] = useState('');
    const [weekdayFilter, setWeekdayFilter] = useState('');
    const [driverFilter, setDriverFilter] = useState('');
    const [searchInput, setSearchInput] = useState('');
    const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
    const [showClientDestinations, setShowClientDestinations] = useState(false);
    const [showPlannedRoute, setShowPlannedRoute] = useState(false);
    const [plannedDate, setPlannedDate] = useState(() => format(bogotaNow(), 'yyyy-MM-dd'));
    const [deleteTarget, setDeleteTarget] = useState<FixedRoute | null>(null);
    const [showForm, setShowForm] = useState(false);
    const search = useDebouncedValue(searchInput, 300);

    const { data: vehicles } = useQuery({
        queryKey: schedulingKeys.vehicles(),
        queryFn: () => apiClient.get<Vehicle[]>('/api/vehicles'),
    });
    const vehicleById = new Map((vehicles ?? []).map((vehicle) => [vehicle.id, vehicle]));

    const { data: drivers } = useDrivers();
    const driverById = new Map((drivers ?? []).map((driver) => [driver.id, driver]));

    const { data: disposalSites } = useQuery({
        queryKey: ['disposal-sites'] as const,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
    });
    const disposalSiteById = useMemo(
        () => new Map((disposalSites ?? []).map((site) => [site.id, site])),
        [disposalSites],
    );

    const {
        data: fixedRoutes,
        isPending,
        error: listError,
        refetch: refetchFixedRoutes,
    } = useQuery({
        queryKey: [...schedulingKeys.fixedRoutes(), vehicleFilter, weekdayFilter, driverFilter, search],
        queryFn: () => apiClient.get<FixedRoute[]>(buildPath(vehicleFilter, weekdayFilter, driverFilter, search)),
    });
    const showOfflineEmptyState = !isOnline && isPending && !fixedRoutes;
    const hasFilters = !!(search || vehicleFilter || weekdayFilter || driverFilter);

    const selectedRoute = fixedRoutes?.find((r) => r.id === selectedRouteId);
    const effectiveShowClientDestinations = showClientDestinations && !!selectedRoute;
    const effectiveShowPlannedRoute = showPlannedRoute && !!selectedRoute;

    const destinationClientIds = useMemo(() => {
        if (!effectiveShowClientDestinations || !selectedRoute) return [];
        return selectedRoute.stops.filter((s) => s.lat !== null && s.lng !== null).map((s) => s.clientId);
    }, [effectiveShowClientDestinations, selectedRoute]);

    const { data: clientDestinations } = useClientFinalDestinations(destinationClientIds);

    const destinationSummary = useMemo(() => {
        if (!effectiveShowClientDestinations || !selectedRoute || !clientDestinations) return null;
        let different = 0;
        let unresolved = 0;
        for (const stop of selectedRoute.stops) {
            if (stop.lat === null || stop.lng === null) continue;
            const siteIds = clientDestinations[stop.clientId] ?? [];
            const otherSiteIds = siteIds.filter((id) => id !== selectedRoute.disposalSiteId);
            if (otherSiteIds.length === 0) continue;
            const hasResolved = otherSiteIds.some((id) => {
                const site = disposalSiteById.get(id);
                return !!site && site.lat !== null && site.lng !== null;
            });
            if (hasResolved) {
                different += 1;
            } else {
                unresolved += 1;
            }
        }
        return { different, unresolved };
    }, [effectiveShowClientDestinations, selectedRoute, clientDestinations, disposalSiteById]);

    const plannedVehicleId = selectedRoute?.vehicleId ?? null;
    const {
        data: plannedRoute,
        isPending: isPlannedRoutePending,
        error: plannedRouteError,
    } = usePlannedRoute(plannedDate, plannedVehicleId, effectiveShowPlannedRoute);

    const plannedSummary = useMemo(() => {
        if (!plannedRoute) return null;
        return {
            drawn: plannedRoute.stops.length,
            approx: plannedRoute.stops.filter((s) => s.locationSource === 'client_estimate').length,
            unplotted: plannedRoute.unplotted.length,
        };
    }, [plannedRoute]);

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
        mutationFn: (id: string) => apiClient.delete<FixedRoute>(`/api/route-templates/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Ruta fija eliminada.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.fixedRoutes() });
        },
    });

    const toggleActive = useMutation<FixedRoute, ApiError, ToggleFixedRouteActiveVariables>({
        mutationKey: schedulingMutationKeys.toggleFixedRouteActive,
        onError: (error) => {
            toast.error(error.message ?? 'No se pudo cambiar el estado.');
        },
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Rutas fijas' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Rutas fijas</h1>
                {can('fixedRoute', 'create') && (
                    <Button disabled={!isOnline} onClick={() => setShowForm(true)}>
                        <Plus />
                        Crear ruta fija
                    </Button>
                )}
            </div>

            {stats && <StatStrip stats={stats} />}

            <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="fixed-routes-search" className="sr-only">
                    Buscar
                </Label>
                <Input
                    id="fixed-routes-search"
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Placa, conductor, tripulante o parada"
                    className="w-72"
                    maxLength={100}
                    autoComplete="off"
                />
                {searchInput && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setSearchInput('')}
                        aria-label="Limpiar búsqueda"
                    >
                        <X />
                    </Button>
                )}
                <Select value={vehicleFilter || 'all'} onValueChange={(v) => setVehicleFilter(v === 'all' ? '' : v)}>
                    <SelectTrigger className="w-56">
                        <SelectValue placeholder="Todos los vehículos" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Todos los vehículos</SelectItem>
                        {vehicles?.map((vehicle) => (
                            <SelectItem key={vehicle.id} value={vehicle.id}>
                                {vehicleLabel(vehicle)}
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
                <Select value={driverFilter || 'all'} onValueChange={(v) => setDriverFilter(v === 'all' ? '' : v)}>
                    <SelectTrigger className="w-56">
                        <SelectValue placeholder="Todos los conductores" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Todos los conductores</SelectItem>
                        {drivers
                            ?.filter((driver) => driver.isActive)
                            .map((driver) => (
                                <SelectItem key={driver.id} value={driver.id}>
                                    {driver.name}
                                </SelectItem>
                            ))}
                    </SelectContent>
                </Select>
            </div>

            {listError && !isOfflineError(listError) && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(listError as ApiError).message ?? 'No se pudieron cargar las rutas fijas.'}
                    </AlertDescription>
                </Alert>
            )}

            {showOfflineEmptyState && (
                <OfflineEmptyState
                    message="No hay rutas fijas guardadas. Conéctate a internet para cargarlas."
                    onRetry={() => void refetchFixedRoutes()}
                />
            )}

            {isPending && !showOfflineEmptyState && (
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            )}

            {!isPending && (!fixedRoutes || fixedRoutes.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    {hasFilters ? 'Ninguna ruta coincide con la búsqueda.' : 'Todavía no hay rutas fijas.'}
                </p>
            )}

            {!!fixedRoutes?.length && (
                <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[22rem_1fr]">
                    <div className="flex flex-col gap-2 overflow-y-auto px-1 pt-1">
                        {fixedRoutes.map((route) => (
                            <FixedRouteCard
                                key={route.id}
                                route={route}
                                color={colorByRouteId.get(route.id) ?? '#055114'}
                                vehicle={vehicleById.get(route.vehicleId)}
                                driver={driverById.get(route.driverId)}
                                disposalSite={route.disposalSiteId ? disposalSiteById.get(route.disposalSiteId) : undefined}
                                isSelected={selectedRouteId === route.id}
                                onSelect={() => setSelectedRouteId(selectedRouteId === route.id ? null : route.id)}
                                canToggleActive={can('fixedRoute', 'toggleActive')}
                                onToggleActive={() =>
                                    toggleActive.mutate({ id: route.id, isActive: !route.isActive })
                                }
                                canUpdate={isOnline && can('fixedRoute', 'update')}
                                onEdit={() =>
                                    navigate({ to: '/fixed-routes/$fixedRouteId/edit', params: { fixedRouteId: route.id } })
                                }
                                canDelete={isOnline && can('fixedRoute', 'delete')}
                                onDelete={() => setDeleteTarget(route)}
                            />
                        ))}
                    </div>
                    <div className="sticky top-18 flex flex-col gap-2 lg:h-[calc(100dvh-280px)] lg:min-h-96">
                        <div className="flex flex-col lg:flex-row lg:flex-wrap gap-4 lg:gap-8">
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="show-client-destinations"
                                    checked={showClientDestinations}
                                    onCheckedChange={(checked) => setShowClientDestinations(!!checked)}
                                    disabled={!selectedRouteId}
                                />
                                <Label htmlFor="show-client-destinations" className="text-sm font-normal text-muted-foreground">
                                    Comparar destino final por cliente
                                </Label>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <Checkbox
                                    id="show-planned-route"
                                    checked={showPlannedRoute}
                                    onCheckedChange={(checked) => setShowPlannedRoute(!!checked)}
                                    disabled={!selectedRouteId}
                                />
                                <Label htmlFor="show-planned-route" className="text-sm font-normal text-muted-foreground">
                                    Ver recorrido programado
                                </Label>
                                <DatePicker
                                    id="planned-route-date"
                                    value={plannedDate}
                                    onChange={(value) => value && setPlannedDate(value)}
                                    disabled={!effectiveShowPlannedRoute}
                                    className="w-60 lg:ml-8"
                                />
                            </div>
                        </div>
                        <div className="flex flex-col lg:flex-row lg:flex-wrap gap-8">
                            {destinationSummary && (
                                <p className="text-xs text-muted-foreground">
                                    {destinationSummary.different} parada(s) con destino distinto al de la ruta
                                    {destinationSummary.unresolved > 0
                                        ? ` · ${destinationSummary.unresolved} sin poder resolver el sitio registrado`
                                        : ''}
                                </p>
                            )}
                            {effectiveShowPlannedRoute && plannedVehicleId && (
                                <div>
                                    <p className="text-xs text-muted-foreground">
                                        Vehículo {(vehicleById.get(plannedVehicleId) ? vehicleLabel(vehicleById.get(plannedVehicleId)!) : plannedVehicleId)} ·{' '}
                                        {format(new Date(`${plannedDate}T00:00:00`), 'PPP', { locale: es })}
                                    </p>
                                    {isPlannedRoutePending && (
                                        <p className="text-xs text-muted-foreground">Cargando recorrido…</p>
                                    )}
                                    {plannedRouteError && (
                                        <p className="text-xs text-destructive">
                                            No se pudo cargar el recorrido programado.
                                        </p>
                                    )}
                                    {plannedSummary &&
                                        (plannedSummary.drawn === 0 && plannedSummary.unplotted === 0 ? (
                                            <p className="text-xs text-muted-foreground">
                                                Sin servicios programados para{' '}
                                                {(vehicleById.get(plannedVehicleId) ? vehicleLabel(vehicleById.get(plannedVehicleId)!) : plannedVehicleId)} el{' '}
                                                {format(new Date(`${plannedDate}T00:00:00`), 'PPP', { locale: es })}.
                                            </p>
                                        ) : (
                                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                                <span>
                                                    {plannedSummary.drawn} servicio(s) en el mapa
                                                    {plannedSummary.approx > 0
                                                        ? ` · ${plannedSummary.approx} con ubicación aproximada`
                                                        : ''}
                                                    {plannedSummary.unplotted > 0
                                                        ? ` · ${plannedSummary.unplotted} sin ubicación`
                                                        : ''}
                                                </span>
                                                {plannedSummary.unplotted > 0 && plannedRoute && (
                                                    <Popover>
                                                        <PopoverTrigger asChild>
                                                            <button
                                                                type="button"
                                                                className="underline underline-offset-2"
                                                            >
                                                                ver
                                                            </button>
                                                        </PopoverTrigger>
                                                        <PopoverContent align="start" className="w-64 text-xs">
                                                            <ul className="flex flex-col gap-1">
                                                                {plannedRoute.unplotted.map((u) => (
                                                                    <li key={u.scheduledServiceId}>
                                                                        {u.clientName ?? u.label ?? u.serviceNumber ?? u.scheduledServiceId}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </PopoverContent>
                                                    </Popover>
                                                )}
                                            </p>
                                        ))}
                                </div>
                            )}
                        </div>
                        <div className="min-h-96 flex-1">
                            <Suspense fallback={<Skeleton className="size-full min-h-96" />}>
                            <FixedRoutesMap
                                routes={fixedRoutes}
                                colorByRouteId={colorByRouteId}
                                strokeClassByRouteId={strokeClassByRouteId}
                                disposalSiteById={disposalSiteById}
                                selectedRouteId={selectedRouteId}
                                showClientDestinations={effectiveShowClientDestinations}
                                clientDestinations={clientDestinations}
                                showPlannedRoute={effectiveShowPlannedRoute}
                                plannedRoute={effectiveShowPlannedRoute ? plannedRoute : undefined}
                            />
                            </Suspense>
                        </div>
                    </div>
                </div>
            )}

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent className='2xl:max-h-[90vh] overflow-x-visible' size="wide">
                    <DialogHeader>
                        <DialogTitle>Crear ruta fija</DialogTitle>
                        <DialogDescription>
                            Configura el vehículo, los días de la semana y los clientes de la ruta.
                        </DialogDescription>
                    </DialogHeader>
                    <FixedRouteForm onDone={() => setShowForm(false)} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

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
                            disabled={remove.isPending || !isOnline}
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
