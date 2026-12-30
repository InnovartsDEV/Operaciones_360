import { bogotaNow } from '@/lib/date-time';
import { vehicleCapacityKg, vehicleLabel, filterAndSortScheduleRows, paginateScheduleRows, type ScheduledService, type ScheduleServiceRow } from '@repo/shared';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { addDays, format, parse, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { AlertCircle, AlertTriangle, ChevronLeft, ChevronRight, Plus, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError, isOfflineError } from '../../../../lib/api-client';
import { useHasModule, usePermissions } from '../../../../lib/permissions';
import { cn } from '../../../../lib/utils';
import { formatDateOnly } from '../../../../lib/date-only';
import { useParametersForType, WASTE_REQUEST_CATALOG_CODES } from '../../../../lib/waste-request-catalogs';
import { schedulingKeys, schedulingMutationKeys, type ExcludeServiceVariables, type CancelServiceVariables, type ReassignVehicleVariables, type UpdatePriorityVariables, type ScheduleServicesParams, type ScheduleWeekDay, useDrivers, useFixedRoutes, useRouteScheduleWeek, useRouteScheduleWeeks, useScheduleServices, useVehicles, ScheduledServiceForm, ScheduledServiceEditForm, ScheduledServiceResultForm, ScheduleRowActions, SchedulePriorityDialog, ScheduleReassignVehicleDialog, type ReassignVehicleInput, ScheduleServiceDetailDialog, scheduleServiceTitle, SCHEDULE_PAGE_SIZES, PRIORITY_BADGE_CLASS, PRIORITY_LABEL, ServiceTypeBadge, WasteTypeChips, ScheduleOverdueBadge, RescheduledBadge, STATUS_BADGE_CLASS, STATUS_LABEL, STATUS_OPTIONS, buildLocalScheduleRows, weeksForRange, assignmentToast } from '../../scheduling';
import { AppLayout } from '../../../../components/AppLayout';
import { DataTable } from '../../../../components/data-table';
import { TruncatedText } from '../../../../components/truncated-text';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Switch } from '../../../../components/ui/switch';
import { SearchInput } from '../../../../components/search-input';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { Skeleton } from '../../../../components/ui/skeleton';
import { EmptyState } from '../../../../components/empty-state';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { Alert, AlertDescription, AlertTitle } from '../../../../components/ui/alert';
import { useDebouncedValue } from '../../../../hooks/use-debounced-value';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { OfflineEmptyState } from '../../../../components/pwa/OfflineEmptyState';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { DateRangePicker, formatDateRangeLabel, type DateRangeValue } from '../../../../components/ui/date-range-picker';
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
} from '../../../../components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { useBusinessTerms } from '../../../../lib/business-terms';

const ALL = '__all__';

function isoDate(date: Date) {
    return format(date, 'yyyy-MM-dd');
}

function rowDayLabel(service: ScheduleServiceRow) {
    return format(parse(service.serviceDate.slice(0, 10), 'yyyy-MM-dd', new Date()), 'EEE d MMM', { locale: es });
}

export function RouteSchedulePage() {
    const terms = useBusinessTerms();
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const [weekStart, setWeekStart] = useState(() => startOfWeek(bogotaNow(), { weekStartsOn: 1 }));
    const [searchInput, setSearchInput] = useState('');
    const [dateRange, setDateRange] = useState<DateRangeValue>(() => {
        const today = isoDate(bogotaNow());
        return { from: today, to: today };
    });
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
    const [reassignTarget, setReassignTarget] = useState<ScheduleServiceRow | null>(null);
    const search = useDebouncedValue(searchInput, 300);

    const weekStartIso = isoDate(weekStart);
    const nextWeekIso = isoDate(addDays(weekStart, 7));
    const hasCachedWeek = (iso: string) =>
        queryClient.getQueryData(schedulingKeys.routeScheduleWeek(iso)) !== undefined;
    const queuedToast = (message: string) =>
        isOnline ? toast.success(message) : toast.info(`${message} Se enviará al reconectar.`);

    const resetPage = () => setPagination((current) => (current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }));
    const goToWeek = (next: Date) => {
        setWeekStart(next);
        setDateRange({ from: isoDate(next), to: isoDate(addDays(next, 6)) });
        resetPage();
    };
    const applyDateRange = (range: DateRangeValue) => {
        const from = range.from ?? isoDate(bogotaNow());
        const to = range.to ?? from;
        setDateRange({ from, to });
        setWeekStart(startOfWeek(parse(from, 'yyyy-MM-dd', new Date()), { weekStartsOn: 1 }));
        resetPage();
    };

    const { data: vehicles } = useVehicles();
    const { data: drivers } = useDrivers();
    const { data: routes } = useFixedRoutes();
    const { data: week, error: weekError, refetch: refetchWeek } = useRouteScheduleWeek(weekStartIso);

    const rangeFrom = dateRange.from ?? isoDate(bogotaNow());
    const rangeTo = dateRange.to ?? rangeFrom;

    const scheduleFilters = useMemo(
        () => ({
            from: rangeFrom,
            to: rangeTo,
            vehicleId: vehicleFilter ?? undefined,
            status: statusFilter ? [statusFilter] : undefined,
            search: search.trim() || undefined,
            overdue: overdueOnly || undefined,
        }),
        [rangeFrom, rangeTo, vehicleFilter, statusFilter, search, overdueOnly],
    );
    const params: ScheduleServicesParams = {
        from: rangeFrom,
        end: rangeTo,
        vehicleId: vehicleFilter ?? undefined,
        status: statusFilter ? [statusFilter] : undefined,
        search: search.trim() || undefined,
        overdue: overdueOnly || undefined,
        limit: pagination.pageSize,
        offset: pagination.pageIndex * pagination.pageSize,
    };
    const apiPage = useScheduleServices(params, isOnline);

    const rangeWeeks = useMemo(() => weeksForRange(rangeFrom, rangeTo), [rangeFrom, rangeTo]);
    const fallbackWeeks = useRouteScheduleWeeks(rangeWeeks, !isOnline || apiPage.isError || rangeWeeks.length > 1);
    const cachedWeeks = useMemo(() => fallbackWeeks.flatMap((entry) => entry.data ?? []), [fallbackWeeks]);
    const scheduleDays = useMemo(() => {
        const byDate = new Map<string, ScheduleWeekDay>();
        for (const day of [...(week ?? []), ...cachedWeeks]) byDate.set(day.date, day);
        return [...byDate.values()];
    }, [week, cachedWeeks]);
    const fromCache = !isOnline || (apiPage.isError && scheduleDays.length > 0);
    const outOfContract = useMemo(
        () =>
            scheduleDays
                .filter((day) => day.date >= rangeFrom && day.date <= rangeTo)
                .flatMap((day) => (day.outOfContract ?? []).map((stop) => ({ ...stop, date: day.date })))
                .sort((a, b) => a.date.localeCompare(b.date)),
        [scheduleDays, rangeFrom, rangeTo],
    );

    const localRows = useMemo(
        () => (fromCache ? buildLocalScheduleRows(scheduleDays, vehicles, drivers, routes) : []),
        [fromCache, scheduleDays, vehicles, drivers, routes],
    );
    const localFiltered = useMemo(
        () => filterAndSortScheduleRows(localRows, scheduleFilters),
        [localRows, scheduleFilters],
    );
    const localPage = paginateScheduleRows(localFiltered, params.limit, params.offset);
    const rows = fromCache ? localPage.items : (apiPage.data?.items ?? []);
    const total = fromCache ? localPage.total : (apiPage.data?.total ?? 0);
    const isLoading = fromCache ? fallbackWeeks.some((entry) => entry.fetchStatus === 'fetching') : apiPage.isPending;
    const showOfflineEmptyState = fromCache && scheduleDays.length === 0;
    const hasFilters = !!(vehicleFilter || statusFilter || overdueOnly || search.trim());

    useEffect(() => {
        if (!isOnline || !week) return;
        void queryClient.prefetchQuery({
            queryKey: schedulingKeys.routeScheduleWeek(nextWeekIso),
            queryFn: () => apiClient.get<ScheduleWeekDay[]>(`/api/schedule/week?start=${nextWeekIso}`),
        });
    }, [isOnline, week, nextWeekIso, queryClient]);

    const vehicleTypesQuery = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType, { includeInactive: true });
    const vehicleTypeById = useMemo(
        () => new Map((vehicleTypesQuery.data ?? []).map((vehicleType) => [vehicleType.id, vehicleType])),
        [vehicleTypesQuery.data],
    );
    const weighingEnabled = useHasModule('WEIGHING');
    const capacityOfVehicle = (vehicleId: string) => {
        const vehicle = (vehicles ?? []).find((candidate) => candidate.id === vehicleId);
        return vehicle ? vehicleCapacityKg(vehicle, weighingEnabled) : null;
    };

    const activeVehicles = useMemo(
        () => (vehicles ?? []).filter((vehicle) => vehicle.isActive).sort((a, b) => vehicleLabel(a).localeCompare(vehicleLabel(b))),
        [vehicles],
    );

    const resetExclude = () => {
        setExcludeTarget(null);
        setReason('');
    };
    const resetReassign = () => setReassignTarget(null);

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
            assignmentToast('Vehículo y conductor actualizados.', result?.meta?.notification);
            resetReassign();
        },
        onError: (err) => toast.error(err.message ?? 'No se pudo cambiar el vehículo.'),
    });
    const reassign = (service: ScheduleServiceRow, input: ReassignVehicleInput) => {
        reassignVehicle.mutate({ weekStartIso, serviceId: service.id, ...input });
        if (!isOnline) {
            queuedToast('Vehículo y conductor actualizados.');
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
                                onReassignVehicle: setReassignTarget,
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
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => (
                    <span className="flex flex-col whitespace-nowrap">
                        <span className="capitalize">{rowDayLabel(row.original)}</span>
                        <span className="text-xs text-muted-foreground">
                            <span className="font-mono">{row.original.pickupTime ?? 'sin hora'}</span>
                            {' · '}
                            <span className="font-mono font-medium text-foreground">
                                {row.original.vehiclePlate ?? '—'}
                            </span>
                        </span>
                    </span>
                ),
            },
            {
                id: 'service',
                header: 'Servicio',
                enableSorting: false,
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <span className="flex min-w-0 flex-col">
                        <TruncatedText value={scheduleServiceTitle(row.original)} width="max-w-56" className="font-medium" />
                        <TruncatedText
                            value={[row.original.address, row.original.fixedRouteName ?? row.original.serviceNumber]
                                .filter((part) => !!part?.trim())
                                .join(' · ')}
                            width="max-w-56"
                            className="text-xs text-muted-foreground"
                        />
                    </span>
                ),
            },
            {
                id: 'wasteTypes',
                header: terms.itemTitle,
                enableSorting: false,
                cell: ({ row }) => (
                    <WasteTypeChips wasteTypes={row.original.wasteTypes} max={1} singleLine className="max-w-44" />
                ),
            },
            {
                id: 'driver',
                header: 'Conductor',
                enableSorting: false,
                cell: ({ row }) => (
                    <TruncatedText
                        value={row.original.driverDisplayName ?? '—'}
                        width="max-w-32"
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
                        <RescheduledBadge from={row.original.rescheduledFrom} compact />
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
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Programación</h1>
                    <p className="text-sm text-muted-foreground">{formatDateRangeLabel({ from: rangeFrom, to: rangeTo })}</p>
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
                    <Button variant="outline" onClick={() => goToWeek(startOfWeek(bogotaNow(), { weekStartsOn: 1 }))}>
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

            <div className="@container w-full">
                <div className="grid grid-cols-1 items-end gap-3 @md:grid-cols-2 @5xl:grid-cols-[minmax(15rem,1fr)_minmax(15rem,18rem)_12rem_11rem_auto]">
                    <div className="grid min-w-0 gap-2 @md:col-span-2 @5xl:col-span-1">
                        <Label htmlFor="schedule-search">Buscar</Label>
                        <SearchInput
                            className="max-w-none min-w-0"
                            id="schedule-search"
                            value={searchInput}
                            onValueChange={(value) => {
                                setSearchInput(value);
                                resetPage();
                            }}
                            placeholder="Placa, conductor o n.º de servicio"
                            autoComplete="off"
                            aria-label="Buscar programación"
                        />
                    </div>
                    <div className="grid min-w-0 gap-2">
                        <Label htmlFor="schedule-range">Rango de fechas</Label>
                        <DateRangePicker
                            id="schedule-range"
                            value={{ from: rangeFrom, to: rangeTo }}
                            onChange={applyDateRange}
                        />
                    </div>
                    <div className="grid min-w-0 gap-2">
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
                                        {vehicleLabel(vehicle)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="schedule-status">Estado</Label>
                        <Select
                            value={statusFilter ?? ALL}
                            onValueChange={(value) => {
                                setStatusFilter(
                                    value === ALL ? null : (value as ScheduledService['status']),
                                );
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
                    <div className="flex h-8 items-center justify-between gap-2 rounded-lg border border-border px-3 @md:justify-start">
                        <Label htmlFor="schedule-overdue" className="font-normal">
                            Solo atrasados
                        </Label>
                        <Switch
                            id="schedule-overdue"
                            checked={overdueOnly}
                            onCheckedChange={(checked) => {
                                setOverdueOnly(checked);
                                resetPage();
                            }}
                        />
                    </div>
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
            {outOfContract.length > 0 && (
                <Alert className="border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    <AlertTriangle />
                    <AlertTitle>Fuera de vigencia del contrato</AlertTitle>
                    <AlertDescription className="text-amber-900 dark:text-amber-200">
                        <p>Estas paradas de ruta fija no generaron servicio porque el contrato del cliente no cubre la fecha:</p>
                        <ul className="mt-1 max-h-36 list-disc overflow-y-auto pl-5 pr-2">
                            {outOfContract.map((stop) => (
                                <li key={`${stop.date}:${stop.fixedRouteStopId}`}>
                                    {formatDateOnly(stop.date)} · {stop.clientName ?? 'Cliente'}
                                    {stop.fixedRouteName ? ` · ${stop.fixedRouteName}` : ''}
                                </li>
                            ))}
                        </ul>
                    </AlertDescription>
                </Alert>
            )}
            {fromCache && isOnline && (
                <Alert>
                    <WifiOff />
                    <AlertDescription>
                        No se pudo consultar el servidor; se muestran los datos guardados del rango.
                    </AlertDescription>
                </Alert>
            )}

            {showOfflineEmptyState && (
                <OfflineEmptyState
                    message="No hay programación guardada para este rango. Conéctate a internet para cargarla."
                    onRetry={() => {
                        void refetchWeek();
                        for (const entry of fallbackWeeks) void entry.refetch();
                    }}
                />
            )}

            {!showOfflineEmptyState && isLoading && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {!showOfflineEmptyState && !isLoading && total === 0 && (
                <EmptyState
                    title={hasFilters ? 'Sin coincidencias' : 'Sin servicios programados'}
                    description={
                        hasFilters
                            ? 'Ningún servicio coincide con los filtros aplicados.'
                            : 'No hay servicios programados en este rango de fechas.'
                    }
                />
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
                            capacity={capacityOfVehicle(detailTarget.vehicleId)}
                            capacityUnit="kg"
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

            <ResponsiveDialog open={!!reassignTarget} onOpenChange={(open) => !open && resetReassign()}>
                <ResponsiveDialogContent size="form">
                    {reassignTarget && (
                        <ScheduleReassignVehicleDialog
                            key={reassignTarget.id}
                            service={reassignTarget}
                            isOnline={isOnline}
                            pending={reassignVehicle.isPending && isOnline}
                            onSave={(input) => reassign(reassignTarget, input)}
                            onCancel={resetReassign}
                        />
                    )}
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

            <AlertDialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Cancelar servicio puntual</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción elimina definitivamente el servicio {cancelTarget?.label ?? cancelTarget?.id}{' '}
                            programado para {cancelTarget?.serviceDate.slice(0, 10)}. No se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setCancelTarget(null)}>Volver</AlertDialogCancel>
                        <AlertDialogAction
                            variant="destructive"
                            disabled={cancel.isPending && isOnline}
                            onClick={() => cancelTarget && cancelService(cancelTarget)}
                        >
                            {cancel.isPending && isOnline ? 'Cancelando…' : 'Cancelar servicio'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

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
