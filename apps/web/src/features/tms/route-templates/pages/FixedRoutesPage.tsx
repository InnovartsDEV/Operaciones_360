import { EmptyState } from '@/components/empty-state';
import { bogotaNow } from '@/lib/date-time';
import { vehicleLabel, type DisposalSite, type FixedRoute, type Vehicle, WEEKDAY_CODES } from '@repo/shared';
import { Suspense, lazy, useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
    AlertCircle,
    AlertTriangle,
    CalendarRange,
    CheckCircle,
    Factory,
    Pencil,
    Plus,
    Recycle,
    Route,
    Trash2,
    Truck,
    User,
    Users,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError, isOfflineError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { OfflineEmptyState } from '../../../../components/pwa/OfflineEmptyState';
import { AppLayout } from '../../../../components/AppLayout';
import {
    FixedRouteCard,
    FixedRouteForm,
    WasteTypeChips,
    routeColor,
    routeStrokeClass,
    schedulingKeys,
    schedulingMutationKeys,
    type ToggleFixedRouteActiveVariables,
    usePlannedRoute,
    useDrivers,
} from '../../scheduling';
import { StatStrip } from '../../../../components/StatStrip';
import { Button } from '../../../../components/ui/button';
import { SearchInput } from '../../../../components/search-input';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Badge } from '../../../../components/ui/badge';
import { ResponsiveDialog, ResponsiveDialogContent } from '../../../../components/responsive-dialog';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Label } from '../../../../components/ui/label';
import { DatePicker } from '../../../../components/ui/date-picker';
import { Popover, PopoverContent, PopoverTrigger } from '../../../../components/ui/popover';
import { useClientFinalDestinations } from '../../scheduling/integration/client-final-destination';
import { useDebouncedValue } from '../../../../hooks/use-debounced-value';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle, AlertDialogFooter } from '../../../../components/ui/alert-dialog';

const FixedRoutesMap = lazy(() =>
    import('../../scheduling/components/FixedRoutesMap').then((m) => ({ default: m.FixedRoutesMap })),
);

const dateFormatter = new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });

function formatValidity(startDate: string | null, endDate: string | null) {
    const formatDate = (value: string) => dateFormatter.format(new Date(`${value.slice(0, 10)}T00:00:00`));
    if (startDate && endDate) return `${formatDate(startDate)} — ${formatDate(endDate)}`;
    if (startDate) return `Desde ${formatDate(startDate)}`;
    if (endDate) return `Hasta ${formatDate(endDate)}`;
    return 'Sin límite de fechas';
}

function buildPath(vehicleId: string, weekday: string, driverId: string, search: string) {
    const params = new URLSearchParams();
    if (vehicleId) params.set('vehicleId', vehicleId);
    if (weekday) params.set('weekday', weekday);
    if (driverId) params.set('driverId', driverId);
    if (search) params.set('search', search);
    const qs = params.toString();
    return `/api/route-templates${qs ? `?${qs}` : ''}`;
}

export function FixedRoutesPage() {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const { can } = usePermissions();
    const terms = useBusinessTerms();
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
    const vehicleById = useMemo(() => new Map((vehicles ?? []).map((vehicle) => [vehicle.id, vehicle])), [vehicles]);

    const { data: drivers } = useDrivers();
    const driverById = useMemo(() => new Map((drivers ?? []).map((driver) => [driver.id, driver])), [drivers]);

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

    const selectedRouteWasteTypes = useMemo(() => {
        if (!selectedRoute) return [];
        return [
            ...new Map(
                selectedRoute.stops
                    .flatMap((stop) => stop.wasteTypes ?? [])
                    .map((wasteType) => [wasteType.id, wasteType]),
            ).values(),
        ].sort((a, b) => a.name.localeCompare(b.name));
    }, [selectedRoute]);

    const selectedStopsWithoutWasteTypes =
        selectedRoute?.stops.filter((stop) => (stop.wasteTypes ?? []).length === 0).length ?? 0;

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
            {
                value: fixedRoutes.length,
                label: 'Rutas totales',
                icon: <Route className="size-3.5 shrink-0" />,
            },
            {
                value: fixedRoutes.filter((r) => r.isActive).length,
                label: 'Activas',
                icon: <CheckCircle className="size-3.5 shrink-0" />,
            },
            {
                value: new Set(fixedRoutes.map((r) => r.vehicleId)).size,
                label: 'Vehículos con ruta',
                icon: <Truck className="size-3.5 shrink-0" />,
            },
        ];
    }, [fixedRoutes]);

    const plannedVehicle = plannedVehicleId ? vehicleById.get(plannedVehicleId) : undefined;
    const plannedVehicleName = plannedVehicle ? vehicleLabel(plannedVehicle) : plannedVehicleId;
    const plannedDateLabel = format(new Date(`${plannedDate}T00:00:00`), 'PPP', { locale: es });
    const selectedVehicle = selectedRoute ? vehicleById.get(selectedRoute.vehicleId) : undefined;
    const selectedDriver = selectedRoute ? driverById.get(selectedRoute.driverId) : undefined;
    const selectedSite = selectedRoute?.disposalSiteId
        ? disposalSiteById.get(selectedRoute.disposalSiteId)
        : undefined;

    function clearFilters() {
        setSearchInput('');
        setVehicleFilter('');
        setWeekdayFilter('');
        setDriverFilter('');
    }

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

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-2.5">
                <SearchInput
                    className="min-w-56 flex-1"
                    id="fixed-routes-search"
                    value={searchInput}
                    onValueChange={setSearchInput}
                    placeholder="Placa, conductor, tripulante o parada"
                    maxLength={100}
                    autoComplete="off"
                    aria-label="Buscar rutas fijas"
                />
                <Select
                    value={vehicleFilter || 'all'}
                    onValueChange={(v) => setVehicleFilter(v === 'all' ? '' : v)}
                >
                    <SelectTrigger className="w-full sm:w-52">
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
                <Select
                    value={weekdayFilter || 'all'}
                    onValueChange={(v) => setWeekdayFilter(v === 'all' ? '' : v)}
                >
                    <SelectTrigger className="w-full sm:w-36">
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
                <Select
                    value={driverFilter || 'all'}
                    onValueChange={(v) => setDriverFilter(v === 'all' ? '' : v)}
                >
                    <SelectTrigger className="w-full sm:w-52">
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
                {hasFilters && (
                    <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                        <X />
                        Limpiar filtros
                    </Button>
                )}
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
                <EmptyState
                    title={hasFilters ? 'Sin coincidencias' : 'Todavía no hay rutas fijas'}
                    description={
                        hasFilters
                            ? 'Ninguna ruta coincide con la búsqueda o los filtros aplicados.'
                            : 'Crea tu primera ruta fija para agilizar la programación.'
                    }
                />
            )}

            {!!fixedRoutes?.length && (
                <div className="grid grid-cols-1 gap-4 lg:h-[calc(100dvh-19.5rem)] lg:min-h-[36rem] lg:grid-cols-[21rem_minmax(0,1fr)]">
                    <div className="flex max-h-[30rem] min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card lg:max-h-none">
                        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
                            <span className="text-sm font-medium text-foreground">
                                Rutas ({fixedRoutes.length})
                            </span>
                            <span className="hidden text-xs text-muted-foreground sm:inline">
                                Selecciona una para verla en el mapa
                            </span>
                        </div>
                        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
                            {fixedRoutes.map((route) => (
                                <FixedRouteCard
                                    key={route.id}
                                    route={route}
                                    color={colorByRouteId.get(route.id) ?? '#055114'}
                                    vehicle={vehicleById.get(route.vehicleId)}
                                    driver={driverById.get(route.driverId)}
                                    disposalSite={
                                        route.disposalSiteId ? disposalSiteById.get(route.disposalSiteId) : undefined
                                    }
                                    isSelected={selectedRouteId === route.id}
                                    onSelect={() => setSelectedRouteId(selectedRouteId === route.id ? null : route.id)}
                                    canToggleActive={can('fixedRoute', 'toggleActive')}
                                    onToggleActive={() =>
                                        toggleActive.mutate({ id: route.id, isActive: !route.isActive })
                                    }
                                />
                            ))}
                        </div>
                    </div>

                    <div className="flex min-h-0 flex-col gap-3">
                        {selectedRoute && (
                            <div className="flex shrink-0 flex-col gap-2 rounded-lg border border-border bg-card p-3">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="flex min-w-0 items-start gap-2">
                                        <span
                                            className="mt-1.5 size-2.5 shrink-0 rounded-full"
                                            style={{
                                                backgroundColor: colorByRouteId.get(selectedRoute.id) ?? '#055114',
                                            }}
                                        />
                                        <div className="grid min-w-0 gap-0.5">
                                            <span className="truncate text-sm font-medium text-foreground">
                                                {selectedRoute.name ?? 'Ruta sin nombre'}
                                            </span>
                                            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                                                <span className="inline-flex items-center gap-1">
                                                    <Truck className="size-3.5 shrink-0" />
                                                    {selectedVehicle
                                                        ? `${vehicleLabel(selectedVehicle)}${selectedVehicle.name ? ` — ${selectedVehicle.name}` : ''}`
                                                        : 'Sin vehículo'}
                                                </span>
                                                <span className="inline-flex items-center gap-1">
                                                    <User className="size-3.5 shrink-0" />
                                                    {selectedDriver?.name ?? 'Sin conductor'}
                                                </span>
                                                <span className="inline-flex items-center gap-1">
                                                    <Users className="size-3.5 shrink-0" />
                                                    {selectedRoute.crew.length === 1
                                                        ? '1 tripulante'
                                                        : `${selectedRoute.crew.length} tripulantes`}
                                                </span>
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        {isOnline && can('fixedRoute', 'update') && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    navigate({
                                                        to: '/fixed-routes/$fixedRouteId/edit',
                                                        params: { fixedRouteId: selectedRoute.id },
                                                    })
                                                }
                                            >
                                                <Pencil />
                                                Editar
                                            </Button>
                                        )}
                                        {isOnline && can('fixedRoute', 'delete') && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon-sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => setDeleteTarget(selectedRoute)}
                                            >
                                                <Trash2 />
                                                <span className="sr-only">Eliminar</span>
                                            </Button>
                                        )}
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                    {selectedRoute.weekdays.map((day) => (
                                        <Badge key={day} variant="outline" className="px-1.5 py-0 text-[10px]">
                                            {day}
                                        </Badge>
                                    ))}
                                    <span className="inline-flex items-center gap-1">
                                        <CalendarRange className="size-3.5 shrink-0" />
                                        {formatValidity(selectedRoute.startDate, selectedRoute.endDate)}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <Factory className="size-3.5 shrink-0" />
                                        {selectedSite?.name ?? 'Sin sitio de disposición'}
                                    </span>
                                </div>

                                <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                                    <Recycle className="mt-0.5 size-3.5 shrink-0" />
                                    <div className="flex min-w-0 flex-col gap-1">
                                        <WasteTypeChips wasteTypes={selectedRouteWasteTypes} max={4} />
                                        {selectedStopsWithoutWasteTypes > 0 && (
                                            <span className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                                                <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                                                {selectedStopsWithoutWasteTypes === 1
                                                    ? `1 parada sin ${terms.item}`
                                                    : `${selectedStopsWithoutWasteTypes} paradas sin ${terms.item}`}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="flex flex-col gap-2 border-t border-border pt-2">
                                    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                                        <div className="flex items-center gap-2">
                                            <Checkbox
                                                id="show-client-destinations"
                                                checked={showClientDestinations}
                                                onCheckedChange={(checked) => setShowClientDestinations(!!checked)}
                                            />
                                            <Label
                                                htmlFor="show-client-destinations"
                                                className="text-xs font-normal text-muted-foreground"
                                            >
                                                Comparar destino final por cliente
                                            </Label>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <Checkbox
                                                id="show-planned-route"
                                                checked={showPlannedRoute}
                                                onCheckedChange={(checked) => setShowPlannedRoute(!!checked)}
                                            />
                                            <Label
                                                htmlFor="show-planned-route"
                                                className="text-xs font-normal text-muted-foreground"
                                            >
                                                Ver recorrido programado
                                            </Label>
                                            <DatePicker
                                                id="planned-route-date"
                                                value={plannedDate}
                                                onChange={(value) => value && setPlannedDate(value)}
                                                disabled={!effectiveShowPlannedRoute}
                                                className="w-52"
                                            />
                                        </div>
                                    </div>
                                    {destinationSummary && (
                                        <p className="text-xs text-muted-foreground">
                                            {destinationSummary.different} parada(s) con destino distinto al de la ruta
                                            {destinationSummary.unresolved > 0
                                                ? ` · ${destinationSummary.unresolved} sin poder resolver el sitio registrado`
                                                : ''}
                                        </p>
                                    )}
                                    {effectiveShowPlannedRoute && plannedVehicleId && (
                                        <div className="flex flex-col gap-0.5">
                                            <p className="text-xs text-muted-foreground">
                                                Vehículo {plannedVehicleName} · {plannedDateLabel}
                                            </p>
                                            {isPlannedRoutePending && (
                                                <p className="text-xs text-muted-foreground">
                                                    Cargando recorrido…
                                                </p>
                                            )}
                                            {plannedRouteError && (
                                                <p className="text-xs text-destructive">
                                                    No se pudo cargar el recorrido programado.
                                                </p>
                                            )}
                                            {plannedSummary &&
                                                (plannedSummary.drawn === 0 && plannedSummary.unplotted === 0 ? (
                                                    <p className="text-xs text-muted-foreground">
                                                        Sin servicios programados para {plannedVehicleName} el{' '}
                                                        {plannedDateLabel}.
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
                                                                                {u.clientName ??
                                                                                    u.label ??
                                                                                    u.serviceNumber ??
                                                                                    u.scheduledServiceId}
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
                            </div>
                        )}

                        <div className="min-h-96 flex-1 overflow-hidden rounded-lg lg:min-h-0">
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
                <ResponsiveDialogContent size="detail" fixedChrome>
                    <DialogHeader className="shrink-0 gap-1 border-b border-border px-4 pt-4 pr-12 pb-3">
                        <DialogTitle>Crear ruta fija</DialogTitle>
                        <DialogDescription>
                            Configura el vehículo, los días y las paradas de la ruta en cuatro pasos.
                        </DialogDescription>
                    </DialogHeader>
                    <FixedRouteForm onDone={() => setShowForm(false)} chrome="dialog" />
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
