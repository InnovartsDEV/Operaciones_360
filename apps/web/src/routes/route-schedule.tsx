import { useEffect, useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
    filterAndSortScheduleRows,
    paginateScheduleRows,
    type ScheduledService,
    type ScheduleServiceRow,
} from '@repo/shared';
import { addDays, format, parse, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { AlertCircle, AlertTriangle, ChevronLeft, ChevronRight, Plus, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError, isOfflineError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { cn } from '../lib/utils';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../lib/waste-request-catalogs';
import {
    schedulingKeys,
    schedulingMutationKeys,
    type ExcludeServiceVariables,
    type CancelServiceVariables,
    type ReassignVehicleVariables,
    type UpdatePriorityVariables,
    type ScheduleServicesParams,
    type ScheduleWeekDay,
    useDrivers,
    useFixedRoutes,
    useRouteScheduleWeek,
    useScheduleServices,
    useVehicles,
    ScheduledServiceForm,
    ScheduledServiceEditForm,
    ScheduledServiceResultForm,
    ScheduleRowActions,
    SchedulePriorityDialog,
    ScheduleServiceDetailDialog,
    scheduleServiceTitle,
    SCHEDULE_PAGE_SIZES,
    PRIORITY_BADGE_CLASS,
    PRIORITY_LABEL,
    ServiceTypeBadge,
    WasteTypeChips,
    ScheduleOverdueBadge,
    RescheduledBadge,
    STATUS_BADGE_CLASS,
    STATUS_LABEL,
    STATUS_OPTIONS,
    buildLocalScheduleRows,
    assignmentToast,
} from '../features/scheduling';
import { AppLayout } from '../components/AppLayout';
import { DataTable } from '../components/data-table';
import { TruncatedText } from '../components/truncated-text';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useOnlineStatus } from '../hooks/use-online-status';
import { InstallBanner } from '../components/pwa/InstallBanner';
import { OfflineEmptyState } from '../components/pwa/OfflineEmptyState';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';

export const Route = createFileRoute('/route-schedule')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'fixedRoute', 'read');
    },
    component: RouteSchedulePage,
});

const ALL = '__all__';

function isoDate(date: Date) {
    return format(date, 'yyyy-MM-dd');
}

function weekRangeLabel(weekStart: Date, weekEnd: Date) {
    return `${format(weekStart, "d 'de' MMMM", { locale: es })} – ${format(weekEnd, "d 'de' MMMM yyyy", { locale: es })}`;
}

function rowDayLabel(service: ScheduleServiceRow) {
    return format(parse(service.serviceDate.slice(0, 10), 'yyyy-MM-dd', new Date()), 'EEE d MMM', { locale: es });
}

function RouteSchedulePage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
    const [searchInput, setSearchInput] = useState('');
    const [dayFilter, setDayFilter] = useState<string | null>(null);
    const [vehicleFilter, setVehicleFilter] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState<ScheduledService['status'] | null>(null);
    const [overdueOnly, setOverdueOnly] = useState(false);
    const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: SCHEDULE_PAGE_SIZES[0] });
    const [detailTarget, setDetailTarget] = useState<ScheduleServiceRow | null>(null);
    const [priorityTarget, setPriorityTarget] = useState<ScheduleServiceRow | null>(null);
    const [excludeTarget, setExcludeTarget] = useState<ScheduledService | null>(null);
    const [reason, setReason] = useState('');
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [editTarget, setEditTarget] = useState<ScheduleServiceRow | null>(null);
    const [cancelTarget, setCancelTarget] = useState<ScheduledService | null>(null);
    const [resultTarget, setResultTarget] = useState<ScheduledService | null>(null);
    const [reassignDate, setReassignDate] = useState<string | null>(null);
    const [reassignFrom, setReassignFrom] = useState('');
    const [reassignTo, setReassignTo] = useState('');
    const [reassignReason, setReassignReason] = useState('');
    const search = useDebouncedValue(searchInput, 300);

    const weekStartIso = isoDate(weekStart);
    const nextWeekIso = isoDate(addDays(weekStart, 7));
    const weekEnd = addDays(weekStart, 6);
    const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
    const hasCachedWeek = (iso: string) =>
        queryClient.getQueryData(schedulingKeys.routeScheduleWeek(iso)) !== undefined;
    const queuedToast = (message: string) =>
        isOnline ? toast.success(message) : toast.info(`${message} Se enviará al reconectar.`);

    const resetPage = () => setPagination((current) => (current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }));
    const goToWeek = (next: Date) => {
        setWeekStart(next);
        setDayFilter(null);
        resetPage();
    };

    const { data: vehicles } = useVehicles();
    const { data: drivers } = useDrivers();
    const { data: routes } = useFixedRoutes();
    const { data: week, isPending: weekPending, error: weekError, refetch: refetchWeek } = useRouteScheduleWeek(weekStartIso);

    const scheduleFilters = useMemo(
        () => ({
            date: dayFilter ?? undefined,
            vehicleId: vehicleFilter ?? undefined,
            status: statusFilter ? [statusFilter] : undefined,
            search: search.trim() || undefined,
            overdue: overdueOnly || undefined,
        }),
        [dayFilter, vehicleFilter, statusFilter, search, overdueOnly],
    );
    const params: ScheduleServicesParams = {
        start: weekStartIso,
        ...scheduleFilters,
        limit: pagination.pageSize,
        offset: pagination.pageIndex * pagination.pageSize,
    };
    const apiPage = useScheduleServices(params, isOnline);
    const fromCache = !isOnline || (apiPage.isError && !!week);

    const localRows = useMemo(
        () => (fromCache ? buildLocalScheduleRows(week, vehicles, drivers, routes) : []),
        [fromCache, week, vehicles, drivers, routes],
    );
    const localFiltered = useMemo(
        () => filterAndSortScheduleRows(localRows, scheduleFilters),
        [localRows, scheduleFilters],
    );
    const localPage = paginateScheduleRows(localFiltered, params.limit, params.offset);
    const rows = fromCache ? localPage.items : (apiPage.data?.items ?? []);
    const total = fromCache ? localPage.total : (apiPage.data?.total ?? 0);
    const isLoading = fromCache ? weekPending : apiPage.isPending;
    const showOfflineEmptyState = fromCache && weekPending && !week;
    const hasFilters = !!(dayFilter || vehicleFilter || statusFilter || overdueOnly || search.trim());

    useEffect(() => {
        if (!isOnline || !week) return;
        void queryClient.prefetchQuery({
            queryKey: schedulingKeys.routeScheduleWeek(nextWeekIso),
            queryFn: () => apiClient.get<ScheduleWeekDay[]>(`/api/route-schedule/week?start=${nextWeekIso}`),
        });
    }, [isOnline, week, nextWeekIso, queryClient]);

    const vehicleTypeParams = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const measurementUnitParams = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const vehicleTypeById = useMemo(
        () => new Map((vehicleTypeParams.data ?? []).map((parameter) => [parameter.id, parameter])),
        [vehicleTypeParams.data],
    );
    const unitNameById = useMemo(
        () => new Map((measurementUnitParams.data ?? []).map((unit) => [unit.id, unit.name])),
        [measurementUnitParams.data],
    );
    const capacityOf = (typeId: string | null) => {
        const raw = typeId ? vehicleTypeById.get(typeId)?.attributes?.capacidad_maxima : undefined;
        return typeof raw === 'number' ? raw : null;
    };
    const capacityUnitOf = (typeId: string | null) => {
        const unitId = typeId ? vehicleTypeById.get(typeId)?.attributes?.capacidadMaximaUnidadId : undefined;
        return typeof unitId === 'string' ? (unitNameById.get(unitId) ?? null) : null;
    };

    const activeVehicles = useMemo(
        () => (vehicles ?? []).filter((vehicle) => vehicle.isActive).sort((a, b) => a.plate.localeCompare(b.plate)),
        [vehicles],
    );

    const resetExclude = () => {
        setExcludeTarget(null);
        setReason('');
    };
    const resetReassign = () => {
        setReassignDate(null);
        setReassignFrom('');
        setReassignTo('');
        setReassignReason('');
    };

    const exclude = useMutation<unknown, ApiError, ExcludeServiceVariables>({
        mutationKey: schedulingMutationKeys.excludeService,
        onSuccess: () => {
            queuedToast('Servicio excluido para esta fecha.');
            resetExclude();
        },
        onError: (err) => toast.error(err.message ?? 'No se pudo excluir el servicio.'),
    });
    const excludeService = (service: ScheduledService) => {
        exclude.mutate({
            weekStartIso,
            serviceId: service.id,
            fixedRouteStopId: service.fixedRouteStopId,
            date: service.serviceDate,
            reason: reason || undefined,
        });
        if (!isOnline) {
            queuedToast('Servicio excluido para esta fecha.');
            resetExclude();
        }
    };

    const cancel = useMutation<unknown, ApiError, CancelServiceVariables>({
        mutationKey: schedulingMutationKeys.cancelService,
        onSuccess: () => {
            queuedToast('Servicio puntual cancelado.');
            setCancelTarget(null);
        },
        onError: (err) => toast.error(err.message ?? 'No se pudo cancelar el servicio.'),
    });
    const cancelService = (service: ScheduledService) => {
        cancel.mutate({ weekStartIso, serviceId: service.id });
        if (!isOnline) {
            queuedToast('Servicio puntual cancelado.');
            setCancelTarget(null);
        }
    };

    const reassignVehicle = useMutation<
        { meta?: { notification?: Parameters<typeof assignmentToast>[1] } },
        ApiError,
        ReassignVehicleVariables
    >({
        mutationKey: schedulingMutationKeys.reassignVehicle,
        onSuccess: (result) => {
            assignmentToast('Servicios trasladados al vehículo alterno.', result?.meta?.notification);
            resetReassign();
        },
        onError: (err) => toast.error(err.message ?? 'No se pudo trasladar los servicios.'),
    });
    const reassign = () => {
        if (!reassignDate) return;
        reassignVehicle.mutate({
            weekStartIso,
            date: reassignDate,
            fromVehicleId: reassignFrom,
            toVehicleId: reassignTo,
            reason: reassignReason,
        });
        if (!isOnline) {
            queuedToast('Servicios trasladados al vehículo alterno.');
            resetReassign();
        }
    };

    const updatePriority = useMutation<unknown, ApiError, UpdatePriorityVariables>({
        mutationKey: schedulingMutationKeys.updatePriority,
        onSuccess: () => {
            queuedToast('Prioridad actualizada.');
            setPriorityTarget(null);
        },
        onError: (err) => toast.error(err.message ?? 'No se pudo actualizar la prioridad.'),
    });
    const changePriority = (service: ScheduledService, priority: ScheduledService['priority']) => {
        updatePriority.mutate({ weekStartIso, serviceId: service.id, priority });
        if (!isOnline) {
            queuedToast('Prioridad actualizada.');
            setPriorityTarget(null);
        }
    };

    const capabilities = {
        canExclude: can('fixedRoute', 'exclude'),
        canCancel: can('scheduledService', 'delete'),
        canRecordResult: can('scheduledService', 'recordResult'),
        canUpdatePriority: can('scheduledService', 'updatePriority'),
        canReassignVehicle: can('fixedRoute', 'reassignVehicle'),
        canUpdate: can('scheduledService', 'update'),
    };
    const canCreateScheduledService = can('scheduledService', 'create');

    const columns: ColumnDef<ScheduleServiceRow>[] = [
            {
                id: 'actions',
                header: () => <span className="sr-only">Acciones</span>,
                enableSorting: false,
                cell: ({ row }) => (
                    <div className="flex">
                        <ScheduleRowActions
                            service={row.original}
                            capabilities={capabilities}
                            isOnline={isOnline}
                            handlers={{
                                onEdit: setEditTarget,
                                onOpenDetail: setDetailTarget,
                                onExclude: setExcludeTarget,
                                onCancel: setCancelTarget,
                                onOpenResult: setResultTarget,
                                onOpenPriority: (service) => setPriorityTarget(service as ScheduleServiceRow),
                                onReassignVehicle: (service) => {
                                    setReassignDate(service.serviceDate.slice(0, 10));
                                    setReassignFrom(service.vehicleId);
                                    setReassignTo('');
                                    setReassignReason('');
                                },
                            }}
                        />
                    </div>
                ),
            },
            {
                id: 'type',
                header: 'Tipo',
                enableSorting: false,
                cell: ({ row }) => <ServiceTypeBadge sourceType={row.original.sourceType} />,
            },
            {
                id: 'date',
                header: 'Fecha',
                enableSorting: false,
                cell: ({ row }) => (
                    <span className="flex flex-col whitespace-nowrap">
                        <span className="capitalize">{rowDayLabel(row.original)}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                            {row.original.pickupTime ?? 'sin hora'}
                        </span>
                    </span>
                ),
            },
            {
                id: 'vehicle',
                header: 'Vehículo',
                enableSorting: false,
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => (
                    <span className="font-mono text-xs font-medium">{row.original.vehiclePlate ?? '—'}</span>
                ),
            },
            {
                id: 'service',
                header: 'Servicio',
                enableSorting: false,
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <span className="flex min-w-0 flex-col">
                        <TruncatedText value={scheduleServiceTitle(row.original)} width="max-w-60" className="font-medium" />
                        <span className="text-xs text-muted-foreground">
                            {row.original.fixedRouteName ?? row.original.serviceNumber ?? '—'}
                        </span>
                    </span>
                ),
            },
            {
                id: 'address',
                header: 'Dirección',
                enableSorting: false,
                cell: ({ row }) => (
                    <TruncatedText
                        value={row.original.address ?? '—'}
                        width="max-w-60"
                        className="text-muted-foreground"
                    />
                ),
            },
            {
                id: 'wasteTypes',
                header: 'Residuo',
                enableSorting: false,
                cell: ({ row }) => <WasteTypeChips wasteTypes={row.original.wasteTypes} max={3} className="max-w-56" />,
            },
            {
                id: 'driver',
                header: 'Conductor',
                enableSorting: false,
                cell: ({ row }) => (
                    <TruncatedText
                        value={row.original.driverDisplayName ?? '—'}
                        width="max-w-44"
                        className="text-muted-foreground"
                    />
                ),
            },
            {
                id: 'status',
                header: 'Estado',
                enableSorting: false,
                cell: ({ row }) => (
                    <span className="flex flex-wrap items-center gap-1">
                        <Badge
                            variant="outline"
                            className={cn('border-transparent font-normal', STATUS_BADGE_CLASS[row.original.status])}
                        >
                            {STATUS_LABEL[row.original.status]}
                        </Badge>
                        <ScheduleOverdueBadge service={row.original} />
                        <RescheduledBadge from={row.original.rescheduledFrom} />
                        {(row.original.priority === 'ALTA' || row.original.priority === 'URGENTE') && (
                            <Badge
                                variant="outline"
                                className={cn('border-transparent font-normal', PRIORITY_BADGE_CLASS[row.original.priority])}
                            >
                                <AlertTriangle />
                                {PRIORITY_LABEL[row.original.priority]}
                            </Badge>
                        )}
                    </span>
                ),
            },
    ];

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Programación' }]}>
            <InstallBanner />
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Programación semanal</h1>
                    <p className="text-sm text-muted-foreground">{weekRangeLabel(weekStart, weekEnd)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        variant="outline"
                        size="icon"
                        disabled={!isOnline && !hasCachedWeek(isoDate(addDays(weekStart, -7)))}
                        onClick={() => goToWeek(addDays(weekStart, -7))}
                    >
                        <ChevronLeft />
                        <span className="sr-only">Semana anterior</span>
                    </Button>
                    <Button variant="outline" onClick={() => goToWeek(startOfWeek(new Date(), { weekStartsOn: 1 }))}>
                        Esta semana
                    </Button>
                    <Button
                        variant="outline"
                        size="icon"
                        disabled={!isOnline && !hasCachedWeek(nextWeekIso)}
                        onClick={() => goToWeek(addDays(weekStart, 7))}
                    >
                        <ChevronRight />
                        <span className="sr-only">Semana siguiente</span>
                    </Button>
                    {canCreateScheduledService && (
                        <Button disabled={!isOnline} onClick={() => setShowCreateForm(true)}>
                            <Plus />
                            Servicio puntual
                        </Button>
                    )}
                </div>
            </div>

            <div className="flex flex-wrap items-end gap-3">
                <div className="grid w-full gap-2 sm:max-w-xs">
                    <Label htmlFor="schedule-search">Buscar</Label>
                    <Input
                        id="schedule-search"
                        type="search"
                        value={searchInput}
                        onChange={(e) => {
                            setSearchInput(e.target.value);
                            resetPage();
                        }}
                        placeholder="Placa, conductor o n.º de servicio"
                        autoComplete="off"
                    />
                </div>
                <div className="grid w-full gap-2 sm:w-44">
                    <Label htmlFor="schedule-day">Día</Label>
                    <Select
                        value={dayFilter ?? ALL}
                        onValueChange={(value) => {
                            setDayFilter(value === ALL ? null : value);
                            resetPage();
                        }}
                    >
                        <SelectTrigger id="schedule-day" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL}>Toda la semana</SelectItem>
                            {days.map((date) => (
                                <SelectItem key={isoDate(date)} value={isoDate(date)}>
                                    <span className="capitalize">{format(date, 'EEEE d', { locale: es })}</span>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid w-full gap-2 sm:w-44">
                    <Label htmlFor="schedule-vehicle">Vehículo</Label>
                    <Select
                        value={vehicleFilter ?? ALL}
                        onValueChange={(value) => {
                            setVehicleFilter(value === ALL ? null : value);
                            resetPage();
                        }}
                    >
                        <SelectTrigger id="schedule-vehicle" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL}>Todos</SelectItem>
                            {activeVehicles.map((vehicle) => (
                                <SelectItem key={vehicle.id} value={vehicle.id}>
                                    {vehicle.plate}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid w-full gap-2 sm:w-44">
                    <Label htmlFor="schedule-status">Estado</Label>
                    <Select
                        value={statusFilter ?? ALL}
                        onValueChange={(value) => {
                            setStatusFilter(value === ALL ? null : (value as ScheduledService['status']));
                            resetPage();
                        }}
                    >
                        <SelectTrigger id="schedule-status" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL}>Todos</SelectItem>
                            {STATUS_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="flex h-9 items-center gap-2">
                    <Checkbox
                        id="schedule-overdue"
                        checked={overdueOnly}
                        onCheckedChange={(checked) => {
                            setOverdueOnly(checked === true);
                            resetPage();
                        }}
                    />
                    <Label htmlFor="schedule-overdue">Solo atrasados</Label>
                </div>
            </div>

            {apiPage.isError && !fromCache && !isOfflineError(apiPage.error) && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(apiPage.error as ApiError).message ?? 'No se pudo cargar la programación.'}
                    </AlertDescription>
                </Alert>
            )}
            {fromCache && weekError && !isOfflineError(weekError) && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(weekError as ApiError).message ?? 'No se pudo cargar la programación.'}
                    </AlertDescription>
                </Alert>
            )}
            {fromCache && isOnline && (
                <Alert>
                    <WifiOff />
                    <AlertDescription>
                        No se pudo consultar el servidor; se muestran los datos guardados de la semana.
                    </AlertDescription>
                </Alert>
            )}

            {showOfflineEmptyState && (
                <OfflineEmptyState
                    message="No hay programación guardada para esta semana. Conéctate a internet para cargarla."
                    onRetry={() => void refetchWeek()}
                />
            )}

            {!showOfflineEmptyState && isLoading && (
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            )}

            {!showOfflineEmptyState && !isLoading && total === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    {hasFilters
                        ? 'Ningún servicio coincide con los filtros.'
                        : 'No hay servicios programados para esta semana.'}
                </p>
            )}

            {!showOfflineEmptyState && !isLoading && total > 0 && (
                <DataTable
                    columns={columns}
                    data={rows}
                    enableColumnFilters={false}
                    manualPagination
                    rowCount={total}
                    pagination={pagination}
                    onPaginationChange={setPagination}
                    pageSizeOptions={SCHEDULE_PAGE_SIZES}
                    defaultPageSize={SCHEDULE_PAGE_SIZES[0]}
                    getRowId={(row) => row.id}
                    emptyMessage="Esta página ya no tiene servicios."
                />
            )}

            <ResponsiveDialog open={!!detailTarget} onOpenChange={(open) => !open && setDetailTarget(null)}>
                <ResponsiveDialogContent size="detail" showCloseButton={false} className="max-h-[90vh] overflow-y-auto">
                    {detailTarget && (
                        <ScheduleServiceDetailDialog
                            service={detailTarget}
                            isOnline={isOnline}
                            capacity={capacityOf(detailTarget.vehicleTypeId)}
                            capacityUnit={capacityUnitOf(detailTarget.vehicleTypeId)}
                            vehicleTypeName={
                                detailTarget.vehicleTypeId
                                    ? (vehicleTypeById.get(detailTarget.vehicleTypeId)?.name ?? null)
                                    : null
                            }
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!priorityTarget} onOpenChange={(open) => !open && setPriorityTarget(null)}>
                <ResponsiveDialogContent size="form">
                    {priorityTarget && (
                        <SchedulePriorityDialog
                            key={priorityTarget.id}
                            service={priorityTarget}
                            pending={updatePriority.isPending && isOnline}
                            onSave={(priority) => changePriority(priorityTarget, priority)}
                            onCancel={() => setPriorityTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!reassignDate} onOpenChange={(open) => !open && resetReassign()}>
                <ResponsiveDialogContent size="form">
                    <DialogHeader>
                        <DialogTitle>Cambiar vehículo</DialogTitle>
                        <DialogDescription>
                            Traslada los servicios de un vehículo con novedad a un vehículo alterno, solo para el día
                            elegido. La ruta fija no se modifica.
                        </DialogDescription>
                    </DialogHeader>
                    {(() => {
                        const dayServices = (week ?? []).find((d) => d.date === reassignDate)?.services ?? [];
                        const vehicleById = new Map((vehicles ?? []).map((vehicle) => [vehicle.id, vehicle]));
                        const fromOptions = Array.from(new Set(dayServices.map((s) => s.vehicleId)))
                            .map((id) => vehicleById.get(id))
                            .filter((v): v is NonNullable<typeof v> => !!v);
                        const toOptions = activeVehicles.filter((v) => v.id !== reassignFrom);
                        return (
                            <div className="grid gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="reassign-date">Día</Label>
                                    <Select
                                        value={reassignDate ?? undefined}
                                        onValueChange={(value) => {
                                            setReassignDate(value);
                                            setReassignFrom('');
                                        }}
                                    >
                                        <SelectTrigger id="reassign-date" className="w-full">
                                            <SelectValue placeholder="Selecciona un día" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {days.map((date) => (
                                                <SelectItem key={isoDate(date)} value={isoDate(date)}>
                                                    <span className="capitalize">
                                                        {format(date, "EEEE d 'de' MMMM", { locale: es })}
                                                    </span>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="reassign-from">Vehículo con novedad</Label>
                                    <Select value={reassignFrom || undefined} onValueChange={setReassignFrom}>
                                        <SelectTrigger id="reassign-from" className="w-full">
                                            <SelectValue
                                                placeholder={
                                                    fromOptions.length === 0
                                                        ? 'Ese día no tiene servicios'
                                                        : 'Selecciona un vehículo'
                                                }
                                            />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {fromOptions.map((v) => (
                                                <SelectItem key={v.id} value={v.id}>
                                                    {v.plate}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="reassign-to">Vehículo alterno</Label>
                                    <Select value={reassignTo || undefined} onValueChange={setReassignTo}>
                                        <SelectTrigger id="reassign-to" className="w-full">
                                            <SelectValue placeholder="Selecciona un vehículo" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {toOptions.map((v) => (
                                                <SelectItem key={v.id} value={v.id}>
                                                    {v.plate}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="reassign-reason">Motivo</Label>
                                    <Textarea
                                        id="reassign-reason"
                                        value={reassignReason}
                                        onChange={(e) => setReassignReason(e.target.value)}
                                        placeholder="Novedad mecánica, logística, etc."
                                    />
                                </div>
                            </div>
                        );
                    })()}
                    <DialogFooter>
                        <Button variant="ghost" onClick={resetReassign}>
                            Cancelar
                        </Button>
                        <Button
                            disabled={
                                (reassignVehicle.isPending && isOnline) ||
                                !reassignFrom ||
                                !reassignTo ||
                                !reassignReason.trim()
                            }
                            onClick={reassign}
                        >
                            {reassignVehicle.isPending && isOnline ? 'Trasladando…' : 'Trasladar servicios'}
                        </Button>
                    </DialogFooter>
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!excludeTarget} onOpenChange={(open) => !open && resetExclude()}>
                <ResponsiveDialogContent size="form">
                    <DialogHeader>
                        <DialogTitle>Excluir servicio</DialogTitle>
                        <DialogDescription>
                            Excluye este servicio solo para {excludeTarget?.serviceDate.slice(0, 10)}. La ruta fija no
                            se modifica.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label htmlFor="exclude-reason">Motivo (opcional)</Label>
                        <Textarea id="exclude-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
                    </div>
                    <DialogFooter>
                        <Button variant="ghost" onClick={resetExclude}>
                            Cancelar
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={exclude.isPending && isOnline}
                            onClick={() => excludeTarget && excludeService(excludeTarget)}
                        >
                            {exclude.isPending && isOnline ? 'Excluyendo…' : 'Excluir'}
                        </Button>
                    </DialogFooter>
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
                <ResponsiveDialogContent size="form">
                    <DialogHeader>
                        <DialogTitle>Cancelar servicio puntual</DialogTitle>
                        <DialogDescription>
                            Esta acción elimina definitivamente el servicio {cancelTarget?.label ?? cancelTarget?.id}{' '}
                            programado para {cancelTarget?.serviceDate.slice(0, 10)}. No se puede deshacer.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setCancelTarget(null)}>
                            Volver
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={cancel.isPending && isOnline}
                            onClick={() => cancelTarget && cancelService(cancelTarget)}
                        >
                            {cancel.isPending && isOnline ? 'Cancelando…' : 'Cancelar servicio'}
                        </Button>
                    </DialogFooter>
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={showCreateForm} onOpenChange={setShowCreateForm}>
                <ResponsiveDialogContent size="form" className="max-h-[85vh] overflow-y-auto">
                    <ScheduledServiceForm onDone={() => setShowCreateForm(false)} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
                <ResponsiveDialogContent size="form" className="max-h-[85vh] overflow-y-auto">
                    {editTarget && (
                        <ScheduledServiceEditForm
                            key={editTarget.id}
                            service={editTarget}
                            onDone={() => setEditTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!resultTarget} onOpenChange={(open) => !open && setResultTarget(null)}>
                <ResponsiveDialogContent size="form">
                    {resultTarget && (
                        <ScheduledServiceResultForm service={resultTarget} onDone={() => setResultTarget(null)} />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </AppLayout>
    );
}
