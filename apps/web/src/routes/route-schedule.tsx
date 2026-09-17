import { useEffect, useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ScheduledService } from '@repo/shared';
import { addDays, format, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { AlertCircle, ArrowRightLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError, isOfflineError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../lib/waste-request-catalogs';
import {
    schedulingKeys,
    schedulingMutationKeys,
    type ExcludeServiceVariables,
    type CancelServiceVariables,
    type ReassignVehicleVariables,
    type UpdatePriorityVariables,
    type ScheduleWeekDay,
    useRouteScheduleWeek,
    useVehicles,
    ServiceChip,
    ScheduledServiceForm,
    ScheduledServiceResultForm,
    assignmentToast,
} from '../features/scheduling';
import { AppLayout } from '../components/AppLayout';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { cn } from '../lib/utils';
import { useMediaQuery } from '../hooks/use-media-query';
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

function isoDate(date: Date) {
    return format(date, 'yyyy-MM-dd');
}

function weekRangeLabel(weekStart: Date, weekEnd: Date) {
    const sameMonth = weekStart.getMonth() === weekEnd.getMonth();
    const sameYear = weekStart.getFullYear() === weekEnd.getFullYear();
    if (sameMonth) return format(weekStart, 'MMMM yyyy', { locale: es });
    if (sameYear) {
        return `${format(weekStart, 'MMMM', { locale: es })} – ${format(weekEnd, 'MMMM yyyy', { locale: es })}`;
    }
    return `${format(weekStart, 'MMMM yyyy', { locale: es })} – ${format(weekEnd, 'MMMM yyyy', { locale: es })}`;
}

function RouteSchedulePage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
    const [excludeTarget, setExcludeTarget] = useState<ScheduledService | null>(null);
    const [reason, setReason] = useState('');
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [cancelTarget, setCancelTarget] = useState<ScheduledService | null>(null);
    const [resultTarget, setResultTarget] = useState<ScheduledService | null>(null);
    const [reassignDate, setReassignDate] = useState<string | null>(null);
    const [reassignFrom, setReassignFrom] = useState('');
    const [reassignTo, setReassignTo] = useState('');
    const [reassignReason, setReassignReason] = useState('');
    const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);
    const isCompactWeek = useMediaQuery('(max-width: 1023px)');
    const isOnline = useOnlineStatus();

    const weekStartIso = isoDate(weekStart);
    const nextWeekIso = isoDate(addDays(weekStart, 7));
    const hasCachedWeek = (iso: string) =>
        queryClient.getQueryData(schedulingKeys.routeScheduleWeek(iso)) !== undefined;
    const queuedToast = (message: string) =>
        isOnline ? toast.success(message) : toast.info(`${message} Se enviará al reconectar.`);

    const { data: vehicles } = useVehicles();
    const vehicleById = useMemo(
        () => new Map((vehicles ?? []).map((vehicle) => [vehicle.id, vehicle])),
        [vehicles],
    );

    const { data: week, isPending, error, refetch: refetchWeek } = useRouteScheduleWeek(weekStartIso);
    const showOfflineEmptyState = !isOnline && isPending && !week;

    useEffect(() => {
        // solo tras cargar la semana visible, para no competir con ella
        if (!isOnline || !week) return;
        void queryClient.prefetchQuery({
            queryKey: schedulingKeys.routeScheduleWeek(nextWeekIso),
            queryFn: () => apiClient.get<ScheduleWeekDay[]>(`/api/route-schedule/week?start=${nextWeekIso}`),
        });
    }, [isOnline, week, nextWeekIso, queryClient]);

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
        onError: (err) => {
            toast.error(err.message ?? 'No se pudo excluir el servicio.');
        },
    });
    const excludeService = (service: ScheduledService) => {
        const variables: ExcludeServiceVariables = {
            weekStartIso,
            serviceId: service.id,
            fixedRouteStopId: service.fixedRouteStopId,
            date: service.serviceDate,
            reason: reason || undefined,
        };
        exclude.mutate(variables);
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
        onError: (err) => {
            toast.error(err.message ?? 'No se pudo cancelar el servicio.');
        },
    });
    const cancelService = (service: ScheduledService) => {
        const variables: CancelServiceVariables = { weekStartIso, serviceId: service.id };
        cancel.mutate(variables);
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
        onError: (err) => {
            toast.error(err.message ?? 'No se pudo trasladar los servicios.');
        },
    });
    const reassign = () => {
        if (!reassignDate) return;
        const variables: ReassignVehicleVariables = {
            weekStartIso,
            date: reassignDate,
            fromVehicleId: reassignFrom,
            toVehicleId: reassignTo,
            reason: reassignReason,
        };
        reassignVehicle.mutate(variables);
        if (!isOnline) {
            queuedToast('Servicios trasladados al vehículo alterno.');
            resetReassign();
        }
    };

    const updatePriority = useMutation<unknown, ApiError, UpdatePriorityVariables>({
        mutationKey: schedulingMutationKeys.updatePriority,
        onSuccess: () => {
            queuedToast('Prioridad actualizada.');
        },
        onError: (err) => {
            toast.error(err.message ?? 'No se pudo actualizar la prioridad.');
        },
    });
    const changePriority = (service: ScheduledService, priority: ScheduledService['priority']) => {
        const variables: UpdatePriorityVariables = { weekStartIso, serviceId: service.id, priority };
        updatePriority.mutate(variables);
        if (!isOnline) queuedToast('Prioridad actualizada.');
    };

    const vehicleTypeParams = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const measurementUnitParams = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const measurementUnitNameById = useMemo(() => {
        const map = new Map<string, string>();
        for (const unit of measurementUnitParams.data ?? []) {
            map.set(unit.id, unit.name);
        }
        return map;
    }, [measurementUnitParams.data]);
    const capacityByTypeId = useMemo(() => {
        const map = new Map<string, number>();
        for (const parameter of vehicleTypeParams.data ?? []) {
            const raw = parameter.attributes?.capacidad_maxima;
            if (typeof raw === 'number') map.set(parameter.id, raw);
        }
        return map;
    }, [vehicleTypeParams.data]);
    const capacityUnitByTypeId = useMemo(() => {
        const map = new Map<string, string>();
        for (const parameter of vehicleTypeParams.data ?? []) {
            const unitId = parameter.attributes?.capacidadMaximaUnidadId;
            if (typeof unitId !== 'string' || !unitId) continue;
            const unitName = measurementUnitNameById.get(unitId);
            if (unitName) map.set(parameter.id, unitName);
        }
        return map;
    }, [vehicleTypeParams.data, measurementUnitNameById]);

    const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
    const weekIsos = useMemo(() => days.map(isoDate), [days]);
    const todayIso = isoDate(new Date());
    const activeDayIso =
        selectedDayIso && weekIsos.includes(selectedDayIso)
            ? selectedDayIso
            : weekIsos.includes(todayIso)
              ? todayIso
              : weekIsos[0];
    const visibleDays = isCompactWeek ? days.filter((date) => isoDate(date) === activeDayIso) : days;
    const weekEnd = addDays(weekStart, 6);
    const canExclude = can('fixedRoute', 'exclude');
    const canReassignVehicle = can('fixedRoute', 'reassignVehicle');
    const canCreateScheduledService = can('scheduledService', 'create');
    const canCancelScheduledService = can('scheduledService', 'delete');
    const canRecordResult = can('scheduledService', 'recordResult');
    const canUpdatePriority = can('scheduledService', 'updatePriority');

    const servicesByDay = useMemo(
        () => new Map((week ?? []).map((day) => [day.date, day.services])),
        [week],
    );

    const vehicleSummaries = useMemo(
        () =>
            (vehicles ?? [])
                .filter((v) => v.isActive)
                .map((vehicle) => {
                    const capacity = vehicle.vehicleTypeId
                        ? (capacityByTypeId.get(vehicle.vehicleTypeId) ?? null)
                        : null;
                    const capacityUnit = vehicle.vehicleTypeId
                        ? (capacityUnitByTypeId.get(vehicle.vehicleTypeId) ?? null)
                        : null;
                    const dayLoads = weekIsos.map((iso) => {
                        const services = servicesByDay.get(iso) ?? [];
                        let count = 0;
                        let load = 0;
                        for (const service of services) {
                            if (service.vehicleId !== vehicle.id) continue;
                            count++;
                            load += service.estimatedLoad ?? 0;
                        }
                        return { iso, count, load };
                    });
                    const totalCount = dayLoads.reduce((sum, d) => sum + d.count, 0);
                    return { vehicle, capacity, capacityUnit, dayLoads, totalCount };
                })
                .filter((s) => s.totalCount > 0),
        [vehicles, weekIsos, servicesByDay, capacityByTypeId, capacityUnitByTypeId],
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Programación' }]}>
            <InstallBanner />
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Programación semanal</h1>
                    <p className="text-sm capitalize text-muted-foreground">{weekRangeLabel(weekStart, weekEnd)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        variant="outline"
                        size="icon-sm"
                        disabled={!isOnline && !hasCachedWeek(isoDate(addDays(weekStart, -7)))}
                        onClick={() => setWeekStart(addDays(weekStart, -7))}
                    >
                        <ChevronLeft />
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}
                    >
                        Hoy
                    </Button>
                    <Button
                        variant="outline"
                        size="icon-sm"
                        disabled={!isOnline && !hasCachedWeek(nextWeekIso)}
                        onClick={() => setWeekStart(addDays(weekStart, 7))}
                    >
                        <ChevronRight />
                    </Button>
                    {canCreateScheduledService && (
                        <Button size="sm" disabled={!isOnline} onClick={() => setShowCreateForm(true)}>
                            + Servicio puntual
                        </Button>
                    )}
                </div>
            </div>

            {error && !isOfflineError(error) && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar la programación.'}
                    </AlertDescription>
                </Alert>
            )}

            {showOfflineEmptyState && (
                <OfflineEmptyState
                    message="No hay programación guardada para esta semana. Conéctate a internet para cargarla."
                    onRetry={() => void refetchWeek()}
                />
            )}

            {!isPending && vehicleSummaries.length > 0 && (
                <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
                    <p className="text-sm font-medium text-foreground">Servicios por vehículo esta semana</p>
                    <div className="flex flex-wrap gap-3">
                        {vehicleSummaries.map(({ vehicle, capacity, capacityUnit, dayLoads, totalCount }) => (
                            <div
                                key={vehicle.id}
                                className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5"
                            >
                                <span className="font-mono text-xs text-foreground">{vehicle.plate}</span>
                                <span className="text-xs text-muted-foreground">
                                    {totalCount} servicio{totalCount === 1 ? '' : 's'}
                                </span>
                                <div className="flex gap-0.5">
                                    {dayLoads.map(({ iso, load }) => {
                                        const ratio = capacity ? load / capacity : null;
                                        const color =
                                            ratio === null
                                                ? 'bg-muted-foreground/30'
                                                : ratio > 1
                                                  ? 'bg-destructive'
                                                  : ratio >= 0.7
                                                    ? 'bg-amber-500'
                                                    : 'bg-emerald-500';
                                        return (
                                            <span
                                                key={iso}
                                                title={
                                                    capacity
                                                        ? `${iso}: ${load}/${capacity}${capacityUnit ? ` ${capacityUnit}` : ''}`
                                                        : `${iso}: sin capacidad configurada`
                                                }
                                                className={cn('size-2 rounded-full', color)}
                                            />
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {isPending && !showOfflineEmptyState && (
                <div className="grid grid-cols-1 gap-2 lg:grid-cols-7">
                    {Array.from({ length: isCompactWeek ? 1 : 7 }).map((_, i) => (
                        <Skeleton key={i} className="h-96 w-full" />
                    ))}
                </div>
            )}

            {!isPending && week && (
                <>
                <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden">
                    {days.map((date) => {
                        const iso = isoDate(date);
                        const isActive = iso === activeDayIso;
                        const count = week.find((d) => d.date === iso)?.services.length ?? 0;
                        return (
                            <button
                                key={iso}
                                type="button"
                                onClick={() => setSelectedDayIso(iso)}
                                aria-pressed={isActive}
                                className={cn(
                                    'flex min-w-11 flex-1 flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-xs transition-colors',
                                    isActive
                                        ? 'border-primary bg-primary/10 text-foreground'
                                        : 'border-border text-muted-foreground',
                                )}
                            >
                                <span className="capitalize">{format(date, 'EEE', { locale: es })}</span>
                                <span className="text-sm font-medium">{format(date, 'd')}</span>
                                <span className="text-[10px]">{count > 0 ? count : '·'}</span>
                            </button>
                        );
                    })}
                </div>
                <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-7">
                    {visibleDays.map((date) => {
                        const iso = isoDate(date);
                        const day = week.find((d) => d.date === iso);
                        const services = day?.services ?? [];
                        const isToday = isoDate(new Date()) === iso;
                        return (
                            <div key={iso} className="flex flex-col bg-background">
                                <div
                                    className={`flex flex-col items-center gap-0.5 border-b border-border p-2 text-center ${
                                        isToday ? 'bg-primary/10' : ''
                                    }`}
                                >
                                    <span className="text-[11px] capitalize text-muted-foreground">
                                        {format(date, 'EEE', { locale: es })}
                                    </span>
                                    <span
                                        className={`flex size-6 items-center justify-center rounded-full text-sm font-medium ${
                                            isToday ? 'bg-primary text-primary-foreground' : 'text-foreground'
                                        }`}
                                    >
                                        {format(date, 'd')}
                                    </span>
                                    {canReassignVehicle && services.length > 0 && (
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            title="Cambiar vehículo"
                                            onClick={() => {
                                                setReassignDate(iso);
                                                setReassignFrom('');
                                                setReassignTo('');
                                                setReassignReason('');
                                            }}
                                        >
                                            <ArrowRightLeft className="size-3.5" />
                                        </Button>
                                    )}
                                </div>
                                <div className="flex min-h-24 flex-1 flex-col gap-1 overflow-y-auto p-1.5 lg:max-h-[28rem]">
                                    {services.map((service) => (
                                        <ServiceChip
                                            key={service.id}
                                            service={service}
                                            vehicle={vehicleById.get(service.vehicleId)}
                                            onExclude={setExcludeTarget}
                                            canExclude={canExclude}
                                            onCancel={setCancelTarget}
                                            canCancel={canCancelScheduledService}
                                            onOpenResultForm={setResultTarget}
                                            canRecordResult={canRecordResult}
                                            onUpdatePriority={changePriority}
                                            canUpdatePriority={canUpdatePriority}
                                        />
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
                </>
            )}

            <ResponsiveDialog
                open={!!reassignDate}
                onOpenChange={(open) => {
                    if (!open) {
                        setReassignDate(null);
                        setReassignFrom('');
                        setReassignTo('');
                        setReassignReason('');
                    }
                }}
            >
                <ResponsiveDialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Cambiar vehículo</DialogTitle>
                        <DialogDescription>
                            Traslada los servicios programados de un vehículo con novedad a un vehículo alterno,
                            solo para {reassignDate}. La ruta fija no se modifica.
                        </DialogDescription>
                    </DialogHeader>
                    {(() => {
                        const dayServices = (week ?? []).find((d) => d.date === reassignDate)?.services ?? [];
                        const fromOptions = Array.from(new Set(dayServices.map((s) => s.vehicleId)))
                            .map((id) => vehicleById.get(id))
                            .filter((v): v is NonNullable<typeof v> => !!v);
                        const toOptions = (vehicles ?? []).filter(
                            (v) => v.isActive && v.id !== reassignFrom,
                        );
                        return (
                            <div className="grid gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="reassign-from">Vehículo con novedad</Label>
                                    <Select value={reassignFrom || undefined} onValueChange={setReassignFrom}>
                                        <SelectTrigger id="reassign-from" className="w-full">
                                            <SelectValue placeholder="Selecciona un vehículo" />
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
                        <Button variant="ghost" onClick={() => setReassignDate(null)}>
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

            <ResponsiveDialog
                open={!!excludeTarget}
                onOpenChange={(open) => {
                    if (!open) {
                        setExcludeTarget(null);
                        setReason('');
                    }
                }}
            >
                <ResponsiveDialogContent className="sm:max-w-md">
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
                        <Button variant="ghost" onClick={() => setExcludeTarget(null)}>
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
                <ResponsiveDialogContent className="sm:max-w-md">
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
                <ResponsiveDialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
                    <ScheduledServiceForm
                        weekStartIso={weekStartIso}
                        onDone={() => setShowCreateForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!resultTarget} onOpenChange={(open) => !open && setResultTarget(null)}>
                <ResponsiveDialogContent className="sm:max-w-xl">
                    {resultTarget && (
                        <ScheduledServiceResultForm
                            service={resultTarget}
                            weekStartIso={weekStartIso}
                            onDone={() => setResultTarget(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </AppLayout>
    );
}
