import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    DECLARED_KG_SOURCE_LABEL,
    DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE,
    type DisposalTrip,
    type DisposalTripEntry,
    type DisposalTripStatus,
    type Scale,
    type TreatmentWithWasteTypes,
    type WeighingTripDetail,
} from '@repo/shared';
import {
    AlertCircle,
    AlertTriangle,
    Eye,
    FileSpreadsheet,
    LogIn,
    LogOut,
    ListFilter,
    PackageCheck,
    Printer,
    SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { formatDateOnly } from '../../../../lib/date-only';
import { useParametersForType, WASTE_REQUEST_CATALOG_CODES } from '../../../../lib/waste-request-catalogs';
import { useWasteTypesByIds } from '../../../tms/items/lib/waste-types';
import { useDrivers, useVehicle } from '../../../tms/scheduling';
import { STALE } from '../../../../lib/query-config';
import {
    formatNetWeightMethod,
    formatWeighingTime,
    fetchTripDetail,
    formatWeightKg,
    tripUsesTare,
    canRegisterExit,
    UNLOAD_SOURCE_LABEL,
    tripExitAt,
    matchesTripSearch,
    weighingKeys,
    weighingTripsQueryOptions,
    type WeighingTripFilters,
} from '../../../../lib/weighing';
import { rowFade, rowStagger } from '../../../../lib/motion';
import { ParkEntryTypeBadges } from '../../../../components/park-entry-type-badge';
import { DisposalTripStatusBadge, UnloadPendingBadge } from '../../../../components/disposal-trip-status-badge';
import { presentTicket } from '../lib/weighing-ticket';
import { tripEvidencePhotoUrl, useTripEvidence } from '../../../../lib/collection-evidence';
import { CollectionEvidenceDetails } from '../../../../components/CollectionEvidenceDetails';
import { PlateLookupPanel } from '../../../../components/PlateLookupPanel';
import { WeighingEntryForm } from './WeighingEntryForm';
import { WeighingExitForm } from './WeighingExitForm';
import { WeighingAllocationForm } from './WeighingAllocationForm';
import { WeighingExportDialog } from './WeighingExportDialog';
import { WeighingUnloadConfirmDialog } from './WeighingUnloadConfirmDialog';
import { scalesQueryKey } from '../../scales/components/ScaleForm';
import { treatmentsQueryKey } from '../../../../lib/treatment-query-keys';
import { MotionTableBody, MotionTableRow } from '../../../../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { TruckDustAnimation } from './TruckDustAnimation';
import { Badge } from '../../../../components/ui/badge';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DatePicker } from '../../../../components/ui/date-picker';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { SearchInput } from '../../../../components/search-input';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Table, TableCell, TableHead, TableHeader, TableRow } from '../../../../components/ui/table';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const ALL_STATUSES = 'all';

const STATUS_OPTIONS: { value: DisposalTripStatus | typeof ALL_STATUSES; label: string }[] = [
    { value: ALL_STATUSES, label: 'Todos' },
    { value: 'PENDIENTE_INGRESO', label: 'Pendiente ingreso' },
    { value: 'EN_PLANTA', label: 'En planta' },
    { value: 'FINALIZADO', label: 'Finalizado' },
];

function TripStatus({ trip }: { trip: DisposalTrip }) {
    return (
        <span className="flex flex-wrap items-center justify-center gap-1">
            <DisposalTripStatusBadge status={trip.status} />
            <UnloadPendingBadge
                status={trip.status}
                unloadedAt={trip.unloadedAt}
                unloadConfirmationRequired={trip.unloadConfirmationRequired}
            />
            {trip.dateReviewNeeded && (
                <Badge variant="destructive">
                    <AlertTriangle />
                    Revisar fechas
                </Badge>
            )}
        </span>
    );
}

function tripServiceCount(trip: DisposalTrip): number {
    return new Set(trip.entries.map((entry) => entry.scheduledServiceId)).size;
}

function tripGenerators(trip: DisposalTrip): string[] {
    return [...new Set(trip.entries.map((entry) => entry.generatorName))];
}

function tripClients(trip: DisposalTrip): string[] {
    return [
        ...new Set(trip.entries.map((entry) => entry.clientName).filter((name): name is string => !!name)),
    ];
}

export function WeighingTab() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const canEnter = can('weighing', 'registerEntry');
    const canExit = can('weighing', 'registerExit');
    const canPrintTicket = can('weighing', 'read');
    const canExport = can('weighing', 'read');
    const canAdjustAllocation = can('weighing', 'adjustAllocation');

    const [filters, setFilters] = useState<WeighingTripFilters>({ status: null, date: null });
    const [search, setSearch] = useState('');
    const [entryDetail, setEntryDetail] = useState<WeighingTripDetail | null>(null);
    const [exitTrip, setExitTrip] = useState<DisposalTrip | null>(null);
    const [unloadTrip, setUnloadTrip] = useState<DisposalTrip | null>(null);
    const [detailTrip, setDetailTrip] = useState<DisposalTrip | null>(null);
    const [allocation, setAllocation] = useState<{ trip: DisposalTrip; fromDetail: boolean } | null>(null);
    const [showExport, setShowExport] = useState(false);

    const { data: trips, isPending, error } = useQuery(weighingTripsQueryOptions(filters));

    const { data: scales } = useQuery({
        queryKey: scalesQueryKey,
        queryFn: () => apiClient.get<Scale[]>('/api/scales'),
        staleTime: STALE.reference,
    });

    const scaleNameById = useMemo(() => new Map((scales ?? []).map((scale) => [scale.id, scale.name])), [scales]);

    const detailWasteTypes = useWasteTypesByIds(detailTrip?.entries.map((entry) => entry.wasteTypeId) ?? []);
    const { data: origins } = useParametersForType(DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE);
    const { data: treatments } = useQuery({
        queryKey: treatmentsQueryKey,
        queryFn: () => apiClient.get<TreatmentWithWasteTypes[]>('/api/treatments'),
        staleTime: STALE.reference,
    });
    const originNameById = useMemo(
        () => new Map((origins ?? []).map((parameter) => [parameter.id, parameter.name])),
        [origins],
    );
    const treatmentNameById = useMemo(
        () => new Map((treatments ?? []).map((treatment) => [treatment.id, treatment.name])),
        [treatments],
    );

    const { data: vehicleTypes } = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType, { includeInactive: true });
    const vehicleTypeNameById = useMemo(
        () => new Map((vehicleTypes ?? []).map((vehicleType) => [vehicleType.id, vehicleType.name])),
        [vehicleTypes],
    );
    const { data: drivers } = useDrivers();
    const driverNameById = useMemo(
        () => new Map((drivers ?? []).map((driver) => [driver.id, driver.name])),
        [drivers],
    );
    const { data: detailVehicle } = useVehicle(detailTrip?.vehicleId ?? '');
    const canViewEvidence = can('scheduledService', 'viewEvidence');
    const evidenceQuery = useTripEvidence(detailTrip?.id, canViewEvidence);
    const detailVehicleTypeName = detailVehicle?.vehicleTypeId
        ? (vehicleTypeNameById.get(detailVehicle.vehicleTypeId) ?? '—')
        : '—';
    const detailDriverName =
        detailTrip?.driverName ?? (detailTrip?.driverId ? (driverNameById.get(detailTrip.driverId) ?? '—') : '—');

    const visibleTrips = useMemo(
        () =>
            (trips ?? []).filter((trip) =>
                matchesTripSearch(
                    trip,
                    trip.driverName ?? (trip.driverId ? (driverNameById.get(trip.driverId) ?? null) : null),
                    search,
                ),
            ),
        [trips, driverNameById, search],
    );

    function openFromDetail(detail: WeighingTripDetail) {
        const status = detail.trip.status;
        if (status === 'PENDIENTE_INGRESO') {
            if (canEnter) {
                setEntryDetail(detail);
            } else {
                toast.info(`El vehículo ${detail.trip.plate} está pendiente de ingreso.`);
            }
            return;
        }
        if (status === 'EN_PLANTA') {
            if (canExit) {
                if (canRegisterExit(detail.trip)) setExitTrip(detail.trip);
                else setUnloadTrip(detail.trip);
            } else {
                toast.info(`El vehículo ${detail.trip.plate} ya está en planta.`);
            }
            return;
        }
        toast.info(`El viaje del vehículo ${detail.trip.plate} ya fue finalizado.`);
    }

    const lookup = useMutation({
        mutationFn: (trip: { id: string }) => fetchTripDetail(trip.id),
        onSuccess: async (detail) => {
            await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
            openFromDetail(detail);
        },
        onError: (lookupError) => {
            toast.error((lookupError as ApiError).message ?? 'No se pudo consultar el viaje.');
        },
    });

    function startEntry(trip: DisposalTrip) {
        lookup.mutate(trip);
    }

    const canAdjustTrip = (trip: DisposalTrip) =>
        canAdjustAllocation && trip.status === 'FINALIZADO' && trip.netWeight !== null && trip.entries.length > 0;

    function closeAllocation(updated?: DisposalTrip) {
        if (allocation?.fromDetail) setDetailTrip(updated ?? allocation.trip);
        setAllocation(null);
    }

    const renderTripActions = (trip: DisposalTrip) => {
        const showEntry = trip.status === 'PENDIENTE_INGRESO' && canEnter;
        const showExit = trip.status === 'EN_PLANTA' && canExit && canRegisterExit(trip);
        const showUnload = trip.status === 'EN_PLANTA' && canExit && !trip.unloadedAt;
        const unloadItems = showUnload
            ? [
                  {
                      label: trip.unloadConfirmationRequired ? 'Confirmar descarga' : 'Confirmar descarga (opcional)',
                      icon: PackageCheck,
                      disabled: !isOnline,
                      onSelect: () => setUnloadTrip(trip),
                  },
              ]
            : [];
        const exitItems = showExit
            ? [
                  {
                      label: 'Registrar pesaje vacío',
                      icon: LogOut,
                      disabled: !isOnline || lookup.isPending,
                      onSelect: () => setExitTrip(trip),
                  },
              ]
            : [];
        const showEntryTicket = canPrintTicket && trip.status !== 'PENDIENTE_INGRESO';
        const showExitTicket = canPrintTicket && trip.status === 'FINALIZADO';
        return (
            <RowActions
                label={`Acciones del viaje ${trip.plate}`}
                items={[
                    {
                        label: 'Ver detalle',
                        icon: Eye,
                        onSelect: () => setDetailTrip(trip),
                    },
                    ...(showEntry
                        ? [
                              {
                                  label: 'Registrar pesaje lleno',
                                  icon: LogIn,
                                  disabled: !isOnline || lookup.isPending,
                                  onSelect: () => startEntry(trip),
                              },
                          ]
                        : []),
                    ...(trip.unloadConfirmationRequired
                        ? [...unloadItems, ...exitItems]
                        : [...exitItems, ...unloadItems]),
                    ...(canAdjustTrip(trip)
                        ? [
                              {
                                  label: 'Ajustar reparto',
                                  icon: SlidersHorizontal,
                                  disabled: !isOnline,
                                  onSelect: () => setAllocation({ trip, fromDetail: false }),
                              },
                          ]
                        : []),
                    ...(showEntryTicket
                        ? [
                              {
                                  label: 'Regenerar tiquete de entrada',
                                  icon: Printer,
                                  disabled: !isOnline,
                                  separatorBefore: showEntryTicket || showExitTicket,
                                  onSelect: () => void presentTicket(trip.id, 'entry'),
                              },
                          ]
                        : []),
                    ...(showExitTicket
                        ? [
                              {
                                  label: 'Regenerar tiquete de salida',
                                  icon: Printer,
                                  disabled: !isOnline,
                                  separatorBefore: !showEntryTicket,
                                  onSelect: () => void presentTicket(trip.id, 'exit'),
                              },
                          ]
                        : []),
                ]}
            />
        );
    };

    const renderGenerators = (trip: DisposalTrip) => {
        if (trip.entries.length === 0) {
            return <span className="text-muted-foreground">Por registrar</span>;
        }
        const count = trip.servedRequestsCount || tripServiceCount(trip);
        const clients = tripClients(trip);
        const generators = tripGenerators(trip).filter((name) => !clients.includes(name));
        return (
            <span className="flex min-w-0 flex-col">
                <span className="truncate">{(clients.length > 0 ? clients : generators).join(', ')}</span>
                {clients.length > 0 && generators.length > 0 && (
                    <span className="truncate text-xs text-muted-foreground">Generadores: {generators.join(', ')}</span>
                )}
                <span className="text-xs text-muted-foreground">
                    {count} {count === 1 ? 'solicitud atendida' : 'solicitudes atendidas'}
                </span>
            </span>
        );
    };

    const detailEntriesByService = useMemo(() => {
        if (!detailTrip) return [];
        const groups = new Map<string, DisposalTripEntry[]>();
        for (const entry of detailTrip.entries) {
            const list = groups.get(entry.scheduledServiceId) ?? [];
            list.push(entry);
            groups.set(entry.scheduledServiceId, list);
        }
        return [...groups.entries()];
    }, [detailTrip]);

    const siteLabel = (trip: DisposalTrip) =>
        trip.disposalSites.length > 0 ? trip.disposalSites.map((site) => site.name).join(', ') : '—';

    const scaleLabel = (trip: DisposalTrip) => {
        const names = [trip.entryScaleId, trip.exitScaleId]
            .filter((id): id is string => !!id)
            .map((id) => scaleNameById.get(id) ?? '—');
        return names.length > 0 ? [...new Set(names)].join(' → ') : '—';
    };

    return (
        <div className="flex flex-col gap-4">
            <PlateLookupPanel
                canEnter={canEnter}
                canExit={canExit}
                isOnline={isOnline}
                opening={lookup.isPending}
                onOpenTrip={(tripId) => lookup.mutate({ id: tripId })}
                onShowInTable={setSearch}
            />
            <section className="flex flex-col gap-4 border-t border-border pt-5">
                <div className="flex flex-col gap-1">
                    <h2 className="text-lg font-semibold text-foreground">Historial de pesajes</h2>
                    <p className="text-sm text-muted-foreground">
                        Filtra y revisa los viajes registrados en báscula.
                    </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
                    <div className="flex w-full flex-col gap-1.5 sm:w-80">
                        <Label htmlFor="weighing-search" className="flex items-center gap-1.5">
                            <ListFilter className="size-3.5" aria-hidden="true" />
                            Filtrar registros
                        </Label>
                        <SearchInput
                            id="weighing-search"
                            placeholder="Filtrar por placa, conductor, cliente o manifiesto"
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={100}
                            value={search}
                            onValueChange={setSearch}
                            aria-label="Filtrar registros de pesaje"
                        />
                    </div>
                    <div className="flex flex-col gap-1.5 sm:w-48">
                        <Label htmlFor="weighing-status-filter">Estado</Label>
                        <Select
                            value={filters.status ?? ALL_STATUSES}
                            onValueChange={(value) =>
                                setFilters((prev) => ({
                                    ...prev,
                                    status: value === ALL_STATUSES ? null : (value as DisposalTripStatus),
                                }))
                            }
                        >
                            <SelectTrigger id="weighing-status-filter" className="w-full">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {STATUS_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="flex flex-col gap-1.5 sm:w-56">
                        <Label htmlFor="weighing-date-filter">Fecha</Label>
                        <DatePicker
                            id="weighing-date-filter"
                            value={filters.date}
                            onChange={(date) => setFilters((prev) => ({ ...prev, date }))}
                            placeholder="Hoy y viajes abiertos"
                            className="w-full"
                        />
                    </div>
                    {filters.date && (
                        <Button variant="ghost" onClick={() => setFilters((prev) => ({ ...prev, date: null }))}>
                            Volver a hoy
                        </Button>
                    )}
                    {canExport && (
                        <Button variant="outline" className="sm:ml-auto" onClick={() => setShowExport(true)}>
                            <FileSpreadsheet data-icon="inline-start" />
                            Exportar a Excel
                        </Button>
                    )}
                </div>
            </section>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los viajes.'}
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

            {!isPending && !error && visibleTrips.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-10 text-center">
                    <TruckDustAnimation />
                    <p className="text-sm text-muted-foreground">
                        {search.trim() || filters.status
                            ? 'Ningún registro coincide con la búsqueda o el filtro aplicado.'
                            : 'No hay viajes para los filtros seleccionados. Los vehículos aparecen aquí cuando el conductor registra la recolección.'}
                    </p>
                </div>
            )}

            {visibleTrips.length > 0 && (
                <>
                    <RecordCardList>
                        {visibleTrips.map((trip) => (
                            <RecordCard
                                key={trip.id}
                                title={<span className="font-mono">{trip.plate}</span>}
                                subtitle={`Viaje ${trip.tripNumber} · ${formatDateOnly(trip.serviceDate)}`}
                                badge={<TripStatus trip={trip} />}
                                fields={[
                                    { label: 'Tipo de ingreso', value: <ParkEntryTypeBadges types={trip.parkEntryTypes} /> },
                                    { label: 'Clientes', value: renderGenerators(trip) },
                                    { label: 'Sitio', value: siteLabel(trip) },
                                    { label: 'Báscula', value: scaleLabel(trip) },
                                    {
                                        label: 'Entrada',
                                        value: `${formatWeighingTime(trip.entryAt)} · ${formatWeightKg(trip.entryWeight)}`,
                                    },
                                    tripUsesTare(trip)
                                        ? {
                                              label: 'Tara',
                                              value: `${formatWeighingTime(tripExitAt(trip))} · ${formatWeightKg(trip.tareWeight)} (tara)`,
                                          }
                                        : {
                                              label: 'Salida',
                                              value: `${formatWeighingTime(trip.exitAt)} · ${formatWeightKg(trip.exitWeight)}`,
                                          },
                                    { label: 'Peso neto', value: formatWeightKg(trip.netWeight) },
                                ]}
                                actions={renderTripActions(trip)}
                            />
                        ))}
                    </RecordCardList>
                    <DesktopOnly className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="text-center">
                                        <span>Acciones</span>
                                    </TableHead>
                                    <TableHead className="text-center">Estado</TableHead>
                                    <TableHead className="text-center">Placa</TableHead>
                                    <TableHead className="text-center">Tipo de ingreso</TableHead>
                                    <TableHead>Clientes</TableHead>
                                    <TableHead>Sitio · báscula</TableHead>
                                    <TableHead className="text-center">Entrada</TableHead>
                                    <TableHead className="text-center">Salida</TableHead>
                                    <TableHead className="text-center">Neto</TableHead>
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                {visibleTrips.map((trip) => (
                                    <MotionTableRow variants={rowFade} key={trip.id}>
                                        <TableCell className="text-center">{renderTripActions(trip)}</TableCell>
                                        <TableCell>
                                            <TripStatus trip={trip} />
                                        </TableCell>
                                        <TableCell>
                                            <span className="flex flex-col items-center">
                                                <span className="font-mono font-medium">{trip.plate}</span>
                                                <span className="text-xs text-muted-foreground">
                                                    Viaje {trip.tripNumber}
                                                </span>
                                                <span className="text-xs tabular-nums text-muted-foreground">
                                                    {formatDateOnly(trip.serviceDate)}
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-center">
                                            <ParkEntryTypeBadges types={trip.parkEntryTypes} />
                                        </TableCell>
                                        <TableCell>
                                            <div className="w-56 max-w-56" title={tripClients(trip).join(', ')}>
                                                {renderGenerators(trip)}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex w-44 max-w-44 min-w-0 flex-col" title={siteLabel(trip)}>
                                                <span className="truncate">{siteLabel(trip)}</span>
                                                <span className="truncate text-xs text-muted-foreground">
                                                    {scaleLabel(trip)}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-center tabular-nums">
                                            <span className="flex flex-col items-center">
                                                <span>{formatWeightKg(trip.entryWeight)}</span>
                                                <span className="text-xs text-muted-foreground">
                                                    {formatWeighingTime(trip.entryAt)}
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-center tabular-nums">
                                            <span className="flex flex-col items-center">
                                                {tripUsesTare(trip) ? (
                                                    <>
                                                        <span>{formatWeightKg(trip.tareWeight)}</span>
                                                        <span className="text-xs text-muted-foreground">
                                                            {formatWeighingTime(tripExitAt(trip))} · Tara
                                                        </span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <span>{formatWeightKg(trip.exitWeight)}</span>
                                                        <span className="text-xs text-muted-foreground">
                                                            {formatWeighingTime(trip.exitAt)}
                                                        </span>
                                                    </>
                                                )}
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-center font-medium tabular-nums">
                                            {formatWeightKg(trip.netWeight)}
                                        </TableCell>
                                    </MotionTableRow>
                                ))}
                            </MotionTableBody>
                        </Table>
                    </DesktopOnly>
                </>
            )}

            <ResponsiveDialog open={showExport} onOpenChange={setShowExport}>
                <ResponsiveDialogContent size="form" fixedChrome>
                    {showExport && <WeighingExportDialog onDone={() => setShowExport(false)} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!entryDetail} onOpenChange={(open) => !open && setEntryDetail(null)}>
                <ResponsiveDialogContent size="detail" fixedChrome>
                    {entryDetail && (
                        <WeighingEntryForm
                            key={entryDetail.trip.id}
                            detail={entryDetail}
                            scales={scales ?? []}
                            onDone={() => setEntryDetail(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <WeighingUnloadConfirmDialog trip={unloadTrip} onDone={() => setUnloadTrip(null)} />

            <ResponsiveDialog open={!!exitTrip} onOpenChange={(open) => !open && setExitTrip(null)}>
                <ResponsiveDialogContent size="form" fixedChrome>
                    {exitTrip && (
                        <WeighingExitForm
                            key={exitTrip.id}
                            trip={exitTrip}
                            scales={scales ?? []}
                            onDone={() => setExitTrip(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!detailTrip} onOpenChange={(open) => !open && setDetailTrip(null)}>
                <ResponsiveDialogContent size="detail" className="max-h-[85vh] overflow-y-auto">
                    {detailTrip && (
                        <>
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    <span className="font-mono">{detailTrip.plate}</span>
                                    <DisposalTripStatusBadge status={detailTrip.status} />
                                    <UnloadPendingBadge
                                        status={detailTrip.status}
                                        unloadedAt={detailTrip.unloadedAt}
                                        unloadConfirmationRequired={detailTrip.unloadConfirmationRequired}
                                    />
                                </DialogTitle>
                                <DialogDescription>
                                    Viaje {detailTrip.tripNumber} · {formatDateOnly(detailTrip.serviceDate)}
                                </DialogDescription>
                            </DialogHeader>

                            {detailTrip.dateReviewNeeded && (
                                <Alert variant="destructive">
                                    <AlertTriangle />
                                    <AlertDescription>
                                        La fecha y hora de salida es anterior a la de entrada. Un supervisor debe revisar
                                        las fechas de este registro.
                                    </AlertDescription>
                                </Alert>
                            )}

                            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-border p-3 text-sm sm:grid-cols-3">
                                <div>
                                    <dt className="text-xs text-muted-foreground">Tipo de ingreso</dt>
                                    <dd className="text-foreground">
                                        <ParkEntryTypeBadges types={detailTrip.parkEntryTypes} />
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Tipo de vehículo</dt>
                                    <dd className="text-foreground">{detailVehicleTypeName}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Conductor</dt>
                                    <dd className="text-foreground">{detailDriverName}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Celda(s) de disposición</dt>
                                    <dd className="text-foreground">{siteLabel(detailTrip)}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Báscula(s)</dt>
                                    <dd className="text-foreground">{scaleLabel(detailTrip)}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Solicitudes atendidas</dt>
                                    <dd className="text-foreground">{detailTrip.servedRequestsCount || '—'}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Peso neto</dt>
                                    <dd className="font-medium text-foreground">{formatWeightKg(detailTrip.netWeight)}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Método de cálculo</dt>
                                    <dd className="text-foreground">{formatNetWeightMethod(detailTrip.netWeightMethod)}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Entrada</dt>
                                    <dd className="text-foreground">
                                        {formatWeightKg(detailTrip.entryWeight)} · {formatWeighingTime(detailTrip.entryAt)}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Descarga</dt>
                                    <dd className="text-foreground">
                                        {detailTrip.unloadedAt
                                            ? detailTrip.unloadedSource === 'SISTEMA'
                                                ? `${UNLOAD_SOURCE_LABEL.SISTEMA} · ${formatWeighingTime(detailTrip.unloadedAt)}`
                                                : `Confirmada ${formatWeighingTime(detailTrip.unloadedAt)} · ${
                                                      detailTrip.unloadedSource === 'BASCULA'
                                                          ? 'por báscula'
                                                          : 'por el conductor'
                                                  }`
                                            : detailTrip.unloadConfirmationRequired
                                              ? '—'
                                              : 'No requerida'}
                                    </dd>
                                </div>
                                {tripUsesTare(detailTrip) ? (
                                    <div>
                                        <dt className="text-xs text-muted-foreground">Tara del vehículo</dt>
                                        <dd className="text-foreground">
                                            {formatWeightKg(detailTrip.tareWeight)} · {formatWeighingTime(tripExitAt(detailTrip))}
                                        </dd>
                                    </div>
                                ) : (
                                    <div>
                                        <dt className="text-xs text-muted-foreground">Salida</dt>
                                        <dd className="text-foreground">
                                            {formatWeightKg(detailTrip.exitWeight)} ·{' '}
                                            {formatWeighingTime(detailTrip.exitAt)}
                                        </dd>
                                    </div>
                                )}
                                {detailTrip.observations && (
                                    <div className="col-span-2 sm:col-span-3">
                                        <dt className="text-xs text-muted-foreground">Observaciones</dt>
                                        <dd className="text-foreground">{detailTrip.observations}</dd>
                                    </div>
                                )}
                            </dl>

                            {detailEntriesByService.length === 0 ? (
                                <p className="text-sm text-muted-foreground">
                                    Este viaje aún no tiene el ingreso registrado.
                                </p>
                            ) : (
                                <div className="flex flex-col gap-3">
                                    {detailEntriesByService.map(([serviceId, entries]) => (
                                        <div key={serviceId} className="rounded-lg border border-border p-3">
                                            <p className="text-xs text-muted-foreground">
                                                Servicio {serviceId.slice(0, 8)}
                                            </p>
                                            <p className="text-sm font-medium text-foreground">
                                                {entries[0].clientName ?? entries[0].generatorName}
                                            </p>
                                            <ul className="mt-2 flex flex-col gap-2">
                                                {entries.map((entry) => (
                                                    <li
                                                        key={entry.id}
                                                        className="flex flex-col gap-0.5 border-t border-border pt-2 text-sm first:border-t-0 first:pt-0"
                                                    >
                                                        <span className="text-foreground">
                                                            {detailWasteTypes.nameOf(entry.wasteTypeId) ?? entry.wasteTypeId}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            N.º de manifiesto: {entry.manifestNumber ?? '—'}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            Generador: {entry.generatorName}
                                                            {entry.generatorDocument ? ` · ${entry.generatorDocument}` : ''}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            Celda de disposición:{' '}
                                                            {entry.disposalSite
                                                                ? `${entry.disposalSite.name} · ${entry.disposalSite.code}`
                                                                : '—'}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            Origen: {entry.originAddress ?? (entry.originId ? (originNameById.get(entry.originId) ?? entry.originId) : '—')} ·
                                                            Tratamiento:{' '}
                                                            {treatmentNameById.get(entry.treatmentId) ?? entry.treatmentId}
                                                        </span>
                                                        {(entry.declaredKg !== null || entry.allocatedNetWeight !== null) && (
                                                            <span className="text-xs text-muted-foreground tabular-nums">
                                                                {entry.declaredKg !== null &&
                                                                    `Declarado: ${formatWeightKg(entry.declaredKg)}${
                                                                        entry.declaredKgSource
                                                                            ? ` (${DECLARED_KG_SOURCE_LABEL[entry.declaredKgSource].toLowerCase()})`
                                                                            : ''
                                                                    }`}
                                                                {entry.declaredKg !== null && entry.allocatedNetWeight !== null && ' · '}
                                                                {entry.allocatedNetWeight !== null && (
                                                                    <span className="font-medium text-foreground">
                                                                        Neto asignado: {formatWeightKg(entry.allocatedNetWeight)}
                                                                    </span>
                                                                )}
                                                            </span>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {canViewEvidence && (
                                <section className="flex flex-col gap-3">
                                    <h3 className="text-sm font-semibold text-foreground">Evidencias de recolección</h3>
                                    {evidenceQuery.isPending ? (
                                        <Skeleton className="h-24 w-full rounded-lg" />
                                    ) : evidenceQuery.isError ? (
                                        <Alert variant="destructive">
                                            <AlertCircle />
                                            <AlertDescription>No se pudieron cargar las evidencias.</AlertDescription>
                                        </Alert>
                                    ) : (evidenceQuery.data ?? []).length === 0 ? (
                                        <p className="text-sm text-muted-foreground">Sin evidencias registradas</p>
                                    ) : (
                                        (evidenceQuery.data ?? []).map((item) => (
                                            <div key={item.scheduledServiceId} className="rounded-lg border border-border p-3">
                                                <p className="mb-2 text-sm font-medium text-foreground">
                                                    {item.clientName ?? 'Sin cliente'} ·{' '}
                                                    {item.serviceNumber ?? item.label ?? item.scheduledServiceId.slice(0, 8)}
                                                </p>
                                                {item.collection ? (
                                                    <CollectionEvidenceDetails
                                                        evidence={item.collection}
                                                        showClient={false}
                                                        photoUrl={(photoId) =>
                                                            tripEvidencePhotoUrl(detailTrip.id, item.scheduledServiceId, photoId)
                                                        }
                                                    />
                                                ) : (
                                                    <p className="text-sm text-muted-foreground">
                                                        Sin evidencias registradas
                                                    </p>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </section>
                            )}

                            <DialogFooter>
                                {canPrintTicket && detailTrip.status !== 'PENDIENTE_INGRESO' && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => void presentTicket(detailTrip.id, 'entry')}
                                    >
                                        <Printer data-icon="inline-start" />
                                        Regenerar tiquete de entrada
                                    </Button>
                                )}
                                {canPrintTicket && detailTrip.status === 'FINALIZADO' && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => void presentTicket(detailTrip.id, 'exit')}
                                    >
                                        <Printer data-icon="inline-start" />
                                        Regenerar tiquete de salida
                                    </Button>
                                )}
                                {canAdjustTrip(detailTrip) && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => {
                                            setAllocation({ trip: detailTrip, fromDetail: true });
                                            setDetailTrip(null);
                                        }}
                                    >
                                        <SlidersHorizontal data-icon="inline-start" />
                                        Ajustar reparto
                                    </Button>
                                )}
                                <Button type="button" variant="outline" onClick={() => setDetailTrip(null)}>
                                    Cerrar
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!allocation} onOpenChange={(open) => !open && closeAllocation()}>
                <ResponsiveDialogContent size="form" fixedChrome>
                    {allocation && (
                        <WeighingAllocationForm
                            key={allocation.trip.id}
                            trip={allocation.trip}
                            onCancel={() => closeAllocation()}
                            onSaved={(updated) => closeAllocation(updated)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </div>
    );
}
