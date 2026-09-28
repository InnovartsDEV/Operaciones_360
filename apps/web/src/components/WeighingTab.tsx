import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE,
    DISPOSAL_TRIP_STATUSES,
    WASTE_REQUEST_CATALOG_CODES,
    normalizePlate,
    type DisposalSite,
    type DisposalTrip,
    type DisposalTripEntry,
    type DisposalTripStatus,
    type Scale,
    type TreatmentWithWasteTypeIds,
    type WeighingPlateLookup,
    type WeighingTripDetail,
    type WeighingVehicle,
} from '@repo/shared';
import { AlertCircle, Eye, LogIn, LogOut, MoreHorizontal, Search, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { usePermissions } from '../lib/permissions';
import { formatDateOnly } from '../lib/date-only';
import { disposalSitesQueryKey } from '../lib/disposal-sites';
import { useParametersForType } from '../lib/waste-request-catalogs';
import { useDrivers, useVehicle } from '../features/scheduling';
import { STALE } from '../lib/query-config';
import {
    DISPOSAL_TRIP_STATUS_LABEL,
    formatWeighingTime,
    formatWeightKg,
    lookupTripByPlate,
    weighingKeys,
    weighingTripsQueryOptions,
    type WeighingTripFilters,
} from '../lib/weighing';
import { rowFade, rowStagger } from '../lib/motion';
import { StatStrip } from './StatStrip';
import { DisposalTripStatusBadge } from './disposal-trip-status-badge';
import { WeighingEntryForm } from './forms/WeighingEntryForm';
import { WeighingExitForm } from './forms/WeighingExitForm';
import { scalesQueryKey } from './forms/ScaleForm';
import { treatmentsQueryKey } from './forms/TreatmentForm';
import { MotionTableBody, MotionTableRow } from './motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from './record-card';
import { OfflineOrSkeleton } from './pwa/OfflineOrSkeleton';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Alert, AlertDescription } from './ui/alert';
import { Button } from './ui/button';
import { DatePicker } from './ui/date-picker';
import { DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Skeleton } from './ui/skeleton';
import { Table, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { useOnlineStatus } from '../hooks/use-online-status';

const ALL_STATUSES = 'all';

type LookupRequest = { plate: string; vehicleId?: string };

type VehicleChoice = { plate: string; vehicles: WeighingVehicle[] };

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

    const [filters, setFilters] = useState<WeighingTripFilters>({ status: null, date: null });
    const [plateInput, setPlateInput] = useState('');
    const [vehicleChoice, setVehicleChoice] = useState<VehicleChoice | null>(null);
    const [entryDetail, setEntryDetail] = useState<WeighingTripDetail | null>(null);
    const [exitTrip, setExitTrip] = useState<DisposalTrip | null>(null);
    const [detailTrip, setDetailTrip] = useState<DisposalTrip | null>(null);

    const { data: trips, isPending, error } = useQuery(weighingTripsQueryOptions(filters));

    const { data: scales } = useQuery({
        queryKey: scalesQueryKey,
        queryFn: () => apiClient.get<Scale[]>('/api/scales'),
        staleTime: STALE.reference,
    });
    const { data: disposalSites } = useQuery({
        queryKey: disposalSitesQueryKey,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
        staleTime: STALE.reference,
    });

    const siteNameById = useMemo(
        () => new Map((disposalSites ?? []).map((site) => [site.id, site.name])),
        [disposalSites],
    );
    const scaleNameById = useMemo(() => new Map((scales ?? []).map((scale) => [scale.id, scale.name])), [scales]);

    const { data: wasteTypes } = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
    const { data: origins } = useParametersForType(DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE);
    const { data: treatments } = useQuery({
        queryKey: treatmentsQueryKey,
        queryFn: () => apiClient.get<TreatmentWithWasteTypeIds[]>('/api/treatments'),
        staleTime: STALE.reference,
    });
    const wasteTypeNameById = useMemo(
        () => new Map((wasteTypes ?? []).map((parameter) => [parameter.id, parameter.name])),
        [wasteTypes],
    );
    const originNameById = useMemo(
        () => new Map((origins ?? []).map((parameter) => [parameter.id, parameter.name])),
        [origins],
    );
    const treatmentNameById = useMemo(
        () => new Map((treatments ?? []).map((treatment) => [treatment.id, treatment.name])),
        [treatments],
    );

    const { data: vehicleTypes } = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const vehicleTypeNameById = useMemo(
        () => new Map((vehicleTypes ?? []).map((parameter) => [parameter.id, parameter.name])),
        [vehicleTypes],
    );
    const { data: drivers } = useDrivers();
    const driverNameById = useMemo(
        () => new Map((drivers ?? []).map((driver) => [driver.id, driver.name])),
        [drivers],
    );
    const { data: detailVehicle } = useVehicle(detailTrip?.vehicleId ?? '');
    const detailVehicleTypeName = detailVehicle?.vehicleTypeId
        ? (vehicleTypeNameById.get(detailVehicle.vehicleTypeId) ?? '—')
        : '—';
    const detailDriverName = detailTrip?.driverId ? (driverNameById.get(detailTrip.driverId) ?? '—') : '—';

    const stats = useMemo(() => {
        if (!trips) return null;
        const finished = trips.filter((trip) => trip.status === 'FINALIZADO');
        const netTotal = finished.reduce((sum, trip) => sum + (trip.netWeight ?? 0), 0);
        return [
            { value: trips.filter((trip) => trip.status === 'PENDIENTE_INGRESO').length, label: 'Pendientes de ingreso' },
            { value: trips.filter((trip) => trip.status === 'EN_PLANTA').length, label: 'En planta' },
            { value: finished.length, label: 'Finalizados' },
            { value: formatWeightKg(netTotal), label: 'Peso neto finalizado' },
        ];
    }, [trips]);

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
                setExitTrip(detail.trip);
            } else {
                toast.info(`El vehículo ${detail.trip.plate} ya está en planta.`);
            }
            return;
        }
        toast.info(`El viaje del vehículo ${detail.trip.plate} ya fue finalizado.`);
    }

    const lookup = useMutation({
        mutationFn: ({ plate, vehicleId }: LookupRequest) => lookupTripByPlate(plate, vehicleId),
        onSuccess: async (result: WeighingPlateLookup, request) => {
            if (result.kind === 'MULTIPLE_VEHICLES') {
                setVehicleChoice({ plate: normalizePlate(request.plate), vehicles: result.vehicles });
                return;
            }
            setVehicleChoice(null);
            setPlateInput('');
            await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
            openFromDetail(result.detail);
        },
        onError: (lookupError) => {
            toast.error((lookupError as ApiError).message ?? 'No se pudo consultar la placa.');
        },
    });

    function handleSearch(e: FormEvent) {
        e.preventDefault();
        const plate = normalizePlate(plateInput);
        if (!plate) {
            toast.error('Ingresa la placa del vehículo.');
            return;
        }
        lookup.mutate({ plate });
    }

    function startEntry(trip: DisposalTrip) {
        lookup.mutate({ plate: trip.plate, vehicleId: trip.vehicleId });
    }

    const renderTripActions = (trip: DisposalTrip) => {
        const showEntry = trip.status === 'PENDIENTE_INGRESO' && canEnter;
        const showExit = trip.status === 'EN_PLANTA' && canExit;
        return (
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm">
                        <MoreHorizontal />
                        <span className="sr-only">Acciones del viaje {trip.plate}</span>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setDetailTrip(trip)}>
                        <Eye />
                        Ver detalle
                    </DropdownMenuItem>
                    {showEntry && (
                        <DropdownMenuItem disabled={!isOnline || lookup.isPending} onClick={() => startEntry(trip)}>
                            <LogIn />
                            Registrar pesaje lleno
                        </DropdownMenuItem>
                    )}
                    {showExit && (
                        <DropdownMenuItem
                            disabled={!isOnline || lookup.isPending}
                            onClick={() => setExitTrip(trip)}
                        >
                            <LogOut />
                            Registrar salida
                        </DropdownMenuItem>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
        );
    };

    const renderGenerators = (trip: DisposalTrip) => {
        if (trip.entries.length === 0) {
            return <span className="text-muted-foreground">Por registrar</span>;
        }
        const count = tripServiceCount(trip);
        const clients = tripClients(trip);
        const generators = tripGenerators(trip).filter((name) => !clients.includes(name));
        return (
            <span className="flex min-w-0 flex-col">
                <span className="truncate">{(clients.length > 0 ? clients : generators).join(', ')}</span>
                {clients.length > 0 && generators.length > 0 && (
                    <span className="truncate text-xs text-muted-foreground">Generadores: {generators.join(', ')}</span>
                )}
                <span className="text-xs text-muted-foreground">
                    {count} {count === 1 ? 'servicio' : 'servicios'}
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

    const siteLabel = (trip: DisposalTrip) => (trip.disposalSiteId ? (siteNameById.get(trip.disposalSiteId) ?? '—') : '—');

    const scaleLabel = (trip: DisposalTrip) => {
        const names = [trip.entryScaleId, trip.exitScaleId]
            .filter((id): id is string => !!id)
            .map((id) => scaleNameById.get(id) ?? '—');
        return names.length > 0 ? [...new Set(names)].join(' → ') : '—';
    };

    return (
        <div className="flex flex-col gap-4">
            <form
                onSubmit={handleSearch}
                className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3"
                role="search"
            >
                <Label htmlFor="weighing-plate">Buscar vehículo por placa</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                        id="weighing-plate"
                        placeholder="Ej. ABC123"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={20}
                        className="font-mono uppercase sm:max-w-xs"
                        aria-describedby="weighing-search-help"
                        value={plateInput}
                        onChange={(e) => setPlateInput(e.target.value)}
                    />
                    <Button type="submit" disabled={!isOnline || lookup.isPending}>
                        <Search />
                        {lookup.isPending ? 'Buscando…' : 'Buscar'}
                    </Button>
                </div>
                <p id="weighing-search-help" className="text-xs text-muted-foreground">
                    Busca la placa del vehículo que llega a la báscula para registrar su pesaje lleno o su salida.
                </p>
            </form>

            <div className="flex flex-wrap items-end gap-3">
                <div className="grid gap-2">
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
                        <SelectTrigger id="weighing-status-filter" className="w-48">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL_STATUSES}>Todos los estados</SelectItem>
                            {DISPOSAL_TRIP_STATUSES.map((status) => (
                                <SelectItem key={status} value={status}>
                                    {DISPOSAL_TRIP_STATUS_LABEL[status]}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="weighing-date-filter">Fecha</Label>
                    <DatePicker
                        id="weighing-date-filter"
                        value={filters.date}
                        onChange={(date) => setFilters((prev) => ({ ...prev, date }))}
                        placeholder="Hoy y viajes abiertos"
                        className="w-56"
                    />
                </div>
                {filters.date && (
                    <Button variant="ghost" onClick={() => setFilters((prev) => ({ ...prev, date: null }))}>
                        Volver a hoy
                    </Button>
                )}
            </div>

            {stats && <StatStrip stats={stats} />}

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

            {!isPending && !error && (!trips || trips.length === 0) && (
                <div className="flex flex-col items-center gap-2 py-10 text-center">
                    <Truck className="size-6 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm text-muted-foreground">
                        No hay viajes para los filtros seleccionados. Busca una placa para iniciar el ingreso de un
                        vehículo.
                    </p>
                </div>
            )}

            {!!trips?.length && (
                <>
                    <RecordCardList>
                        {trips.map((trip) => (
                            <RecordCard
                                key={trip.id}
                                title={<span className="font-mono">{trip.plate}</span>}
                                subtitle={`Viaje ${trip.tripNumber} · ${formatDateOnly(trip.serviceDate)}`}
                                badge={<DisposalTripStatusBadge status={trip.status} />}
                                fields={[
                                    { label: 'Clientes', value: renderGenerators(trip) },
                                    { label: 'Sitio', value: siteLabel(trip) },
                                    { label: 'Báscula', value: scaleLabel(trip) },
                                    {
                                        label: 'Entrada',
                                        value: `${formatWeighingTime(trip.entryAt)} · ${formatWeightKg(trip.entryWeight)}`,
                                    },
                                    {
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
                                    <TableHead className="text-center">Fecha</TableHead>
                                    <TableHead className="text-center">Clientes</TableHead>
                                    <TableHead className="text-center">Sitio · báscula</TableHead>
                                    <TableHead className="text-center">Entrada</TableHead>
                                    <TableHead className="text-center">Salida</TableHead>
                                    <TableHead className="text-center">Neto</TableHead>
                                    
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                {trips.map((trip) => (
                                    <MotionTableRow variants={rowFade} key={trip.id}>
                                        <TableCell className="text-center">{renderTripActions(trip)}</TableCell>
                                        <TableCell>
                                            <DisposalTripStatusBadge status={trip.status} />
                                        </TableCell>
                                        <TableCell>
                                            <span className="flex flex-col">
                                                <span className="font-mono font-medium">{trip.plate}</span>
                                                <span className="text-xs text-muted-foreground">
                                                    Viaje {trip.tripNumber}
                                                </span>
                                            </span>
                                        </TableCell>
                                        
                                        <TableCell className="text-muted-foreground">
                                            {formatDateOnly(trip.serviceDate)}
                                        </TableCell>
                                        <TableCell className="max-w-56">{renderGenerators(trip)}</TableCell>
                                        <TableCell className="max-w-48">
                                            <span className="flex min-w-0 flex-col">
                                                <span className="truncate">{siteLabel(trip)}</span>
                                                <span className="truncate text-xs text-muted-foreground">
                                                    {scaleLabel(trip)}
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            <span className="flex flex-col items-end">
                                                <span>{formatWeightKg(trip.entryWeight)}</span>
                                                <span className="text-xs text-muted-foreground">
                                                    {formatWeighingTime(trip.entryAt)}
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            <span className="flex flex-col items-end">
                                                <span>{formatWeightKg(trip.exitWeight)}</span>
                                                <span className="text-xs text-muted-foreground">
                                                    {formatWeighingTime(trip.exitAt)}
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-right font-medium tabular-nums">
                                            {formatWeightKg(trip.netWeight)}
                                        </TableCell>
                                        
                                    </MotionTableRow>
                                ))}
                            </MotionTableBody>
                        </Table>
                    </DesktopOnly>
                </>
            )}

            <ResponsiveDialog open={!!vehicleChoice} onOpenChange={(open) => !open && setVehicleChoice(null)}>
                <ResponsiveDialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Selecciona el vehículo</DialogTitle>
                        <DialogDescription>
                            Hay varios vehículos registrados con la placa {vehicleChoice?.plate}. Elige el que está en
                            la báscula.
                        </DialogDescription>
                    </DialogHeader>
                    <ul className="flex flex-col gap-2">
                        {vehicleChoice?.vehicles.map((vehicle) => (
                            <li key={vehicle.id}>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-auto w-full justify-start py-2 text-left"
                                    disabled={lookup.isPending}
                                    onClick={() =>
                                        lookup.mutate({ plate: vehicleChoice.plate, vehicleId: vehicle.id })
                                    }
                                >
                                    <Truck />
                                    <span className="flex min-w-0 flex-col">
                                        <span className="font-mono font-medium">{vehicle.plate}</span>
                                        <span className="truncate text-xs text-muted-foreground">
                                            {vehicle.name ?? 'Sin nombre'}
                                        </span>
                                    </span>
                                </Button>
                            </li>
                        ))}
                    </ul>
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!entryDetail} onOpenChange={(open) => !open && setEntryDetail(null)}>
                <ResponsiveDialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
                    {entryDetail && (
                        <WeighingEntryForm
                            key={entryDetail.trip.id}
                            detail={entryDetail}
                            scales={scales ?? []}
                            siteNameById={siteNameById}
                            onDone={() => setEntryDetail(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!exitTrip} onOpenChange={(open) => !open && setExitTrip(null)}>
                <ResponsiveDialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
                    {exitTrip && (
                        <WeighingExitForm
                            key={exitTrip.id}
                            trip={exitTrip}
                            scales={scales ?? []}
                            siteNameById={siteNameById}
                            onDone={() => setExitTrip(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!detailTrip} onOpenChange={(open) => !open && setDetailTrip(null)}>
                <ResponsiveDialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
                    {detailTrip && (
                        <>
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    <span className="font-mono">{detailTrip.plate}</span>
                                    <DisposalTripStatusBadge status={detailTrip.status} />
                                </DialogTitle>
                                <DialogDescription>
                                    Viaje {detailTrip.tripNumber} · {formatDateOnly(detailTrip.serviceDate)}
                                </DialogDescription>
                            </DialogHeader>

                            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-border p-3 text-sm sm:grid-cols-3">
                                <div>
                                    <dt className="text-xs text-muted-foreground">Tipo de vehículo</dt>
                                    <dd className="text-foreground">{detailVehicleTypeName}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Conductor</dt>
                                    <dd className="text-foreground">{detailDriverName}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Sitio de disposición</dt>
                                    <dd className="text-foreground">{siteLabel(detailTrip)}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Báscula(s)</dt>
                                    <dd className="text-foreground">{scaleLabel(detailTrip)}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Peso neto</dt>
                                    <dd className="font-medium text-foreground">{formatWeightKg(detailTrip.netWeight)}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Entrada</dt>
                                    <dd className="text-foreground">
                                        {formatWeightKg(detailTrip.entryWeight)} · {formatWeighingTime(detailTrip.entryAt)}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Salida</dt>
                                    <dd className="text-foreground">
                                        {formatWeightKg(detailTrip.exitWeight)} · {formatWeighingTime(detailTrip.exitAt)}
                                    </dd>
                                </div>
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
                                                            {wasteTypeNameById.get(entry.wasteTypeId) ?? entry.wasteTypeId}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            Generador: {entry.generatorName}
                                                            {entry.generatorDocument ? ` · ${entry.generatorDocument}` : ''}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            Origen: {originNameById.get(entry.originId) ?? entry.originId} ·
                                                            Tratamiento:{' '}
                                                            {treatmentNameById.get(entry.treatmentId) ?? entry.treatmentId}
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </div>
    );
}
