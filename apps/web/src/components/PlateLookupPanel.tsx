import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    normalizePlate,
    type ClientArrivalResult,
    type PlateClientDelivery,
    type PlateDeliveryWindow,
    DELIVERY_WINDOW_OUTSIDE_LABEL,
    type PlateClientOwner,
    vehicleNeedsTare,
    type PlateHistoryItem,
    type PlateLookupResult,
    type PlatePendingService,
    type PlateUpcomingService,
} from '@repo/shared';
import { AlertCircle, AlertTriangle, ChevronDown, LogIn, LogOut, PackageCheck, Search, Truck } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { formatDateOnly } from '../lib/date-only';
import { formatWeighingTime, formatWeightKg, tripUsesTare, weighingKeys } from '../lib/weighing';
import { useTicketNumberFormatter } from '../lib/ticket-number';
import { DisposalTripStatusBadge, UnloadPendingBadge } from './disposal-trip-status-badge';
import { ParkEntryTypeBadge, ParkEntryTypeBadges } from './park-entry-type-badge';
import { ResponsiveDialog, ResponsiveDialogContent } from './responsive-dialog';
import { Alert, AlertDescription } from './ui/alert';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import { DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
import { Skeleton } from './ui/skeleton';
import { OnlineButton } from '@/components/OnlineButton';


const UPCOMING_STATUS_LABEL: Partial<Record<PlateUpcomingService['status'], string>> = {
    PROGRAMADO: 'Programado',
    CONFIRMADO: 'Confirmado',
    EN_RUTA: 'En ruta',
    RECOLECTANDO: 'Recolectando',
};

const MAX_LISTED_WASTE_TYPES = 12;

function serviceTitle(service: { serviceNumber: string | null; label: string | null }): string {
    return [service.serviceNumber, service.label].filter(Boolean).join(' · ') || 'Servicio';
}

function PendingServiceDetail({ service }: { service: PlatePendingService }) {
    const treatments = [
        ...new Map(
            service.discharges
                .flatMap((discharge) => discharge.suggestedTreatments)
                .map((treatment) => [treatment.id, treatment]),
        ).values(),
    ];
    const allowed = service.allowedWasteTypes;
    return (
        <dl className="grid gap-3 rounded-lg bg-muted/40 p-3 text-sm sm:grid-cols-2">
            <div>
                <dt className="text-xs text-muted-foreground">Cliente</dt>
                <dd>{service.clientName ?? 'Sin cliente'}</dd>
            </div>
            <div>
                <dt className="text-xs text-muted-foreground">NIT / documento</dt>
                <dd>{service.clientDocumentNumber ?? '—'}</dd>
            </div>
            <div>
                <dt className="text-xs text-muted-foreground">Conductor del servicio</dt>
                <dd>{service.driverName ?? 'Sin conductor'}</dd>
            </div>
            <div>
                <dt className="text-xs text-muted-foreground">Manifiesto</dt>
                <dd>{service.manifestNumber ?? '—'}</dd>
            </div>
            <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Generador</dt>
                <dd>
                    {service.clientName ?? '—'}{' '}
                    <span className="text-xs text-muted-foreground">
                        (por defecto, el cliente; el generador real se confirma al registrar el pesaje)
                    </span>
                </dd>
            </div>
            <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Residuos declarados</dt>
                <dd>
                    {service.discharges.length === 0 ? (
                        <span className="text-muted-foreground">El conductor no declaró residuos.</span>
                    ) : (
                        <ul className="flex flex-col gap-0.5">
                            {service.discharges.map((discharge) => (
                                <li key={discharge.wasteTypeId} className="flex flex-wrap items-center gap-2">
                                    <span>{discharge.wasteTypeName ?? 'Residuo sin nombre'}</span>
                                    <span className="tabular-nums text-muted-foreground">
                                        {discharge.quantity} {discharge.measurementUnitName ?? ''}
                                    </span>
                                    {discharge.hazardous && <Badge variant="destructive">RESPEL</Badge>}
                                </li>
                            ))}
                        </ul>
                    )}
                </dd>
            </div>
            <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Tratamientos permitidos</dt>
                <dd>
                    {treatments.length === 0 ? (
                        <span className="text-muted-foreground">Sin tratamientos asociados.</span>
                    ) : (
                        treatments
                            .map((treatment) =>
                                treatment.disposalSite
                                    ? `${treatment.name} (${treatment.disposalSite.name})`
                                    : treatment.name,
                            )
                            .join(', ')
                    )}
                </dd>
            </div>
            {allowed && (
                <div className="sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">Residuos habilitados para el cliente</dt>
                    <dd>
                        {allowed.length === 0 ? (
                            <span className="text-destructive">El cliente no tiene residuos habilitados.</span>
                        ) : (
                            <>
                                {allowed
                                    .slice(0, MAX_LISTED_WASTE_TYPES)
                                    .map((wasteType) => `${wasteType.code} ${wasteType.name}`)
                                    .join(', ')}
                                {allowed.length > MAX_LISTED_WASTE_TYPES && (
                                    <span className="text-muted-foreground">
                                        {' '}
                                        y {allowed.length - MAX_LISTED_WASTE_TYPES} más
                                    </span>
                                )}
                            </>
                        )}
                    </dd>
                </div>
            )}
        </dl>
    );
}

function UpcomingList({ services }: { services: PlateUpcomingService[] }) {
    if (services.length === 0) return null;
    return (
        <section className="grid gap-1.5">
            <h3 className="text-sm font-medium">Próximos servicios de hoy</h3>
            <ul className="flex flex-col gap-1 text-sm">
                {services.map((service) => (
                    <li key={service.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span className="font-medium">{serviceTitle(service)}</span>
                        <span className="text-muted-foreground">{service.clientName ?? 'Sin cliente'}</span>
                        <span className="tabular-nums text-muted-foreground">{service.pickupTime ?? 'Sin hora'}</span>
                        <Badge variant="outline">{UPCOMING_STATUS_LABEL[service.status] ?? service.status}</Badge>
                    </li>
                ))}
            </ul>
        </section>
    );
}

function HistoryRows({ items }: { items: PlateHistoryItem[] }) {
    const formatTicket = useTicketNumberFormatter();
    if (items.length === 0) {
        return <p className="text-sm text-muted-foreground">Sin pesajes registrados.</p>;
    }
    return (
        <ul className="flex flex-col divide-y rounded-lg border">
            {items.map((item) => (
                <li key={item.id} className="grid gap-1 p-2 text-sm">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-medium">{formatDateOnly(item.serviceDate)}</span>
                        <span className="text-muted-foreground">Viaje {item.tripNumber}</span>
                        {item.ticketNumber !== null && (
                            <span className="text-muted-foreground">Tiquete {formatTicket(item.ticketNumber)}</span>
                        )}
                        <ParkEntryTypeBadges types={item.parkEntryTypes} emptyLabel={null} />
                        <span className="tabular-nums text-muted-foreground">
                            Lleno {formatWeightKg(item.entryWeight)} ·{' '}
                            {tripUsesTare(item)
                                ? `Tara vehículo ${formatWeightKg(item.tareWeight)}`
                                : `Vacío ${formatWeightKg(item.exitWeight)}`}{' '}
                            · Neto {formatWeightKg(item.netWeight)}
                        </span>
                    </div>
                    {item.entries.length > 0 && (
                        <ul className="text-xs text-muted-foreground">
                            {item.entries.map((entry, index) => (
                                <li key={index}>
                                    {[entry.clientName, entry.wasteTypeName, entry.generatorName]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </li>
                            ))}
                        </ul>
                    )}
                </li>
            ))}
        </ul>
    );
}

function formatCapacity(capacity: { value: number; unit: string | null }): string {
    return capacity.unit ? `${capacity.value} ${capacity.unit}` : `${capacity.value} (sin unidad configurada)`;
}

function formatKgValue(value: number) {
    return value.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}

function DeliveryWindowBlock({ window }: { window: PlateDeliveryWindow }) {
    return (
        <div className="grid gap-2 rounded-lg border p-2 text-sm">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium">Franja de ingreso</span>
                {window.requestFolio && <span className="text-muted-foreground">Solicitud {window.requestFolio}</span>}
            </p>
            <p className="text-muted-foreground">
                Del {formatDateOnly(window.startDate)} al {formatDateOnly(window.endDate)} · de {window.startTime} a{' '}
                {window.endTime}
            </p>
            <p className="tabular-nums text-muted-foreground">
                {window.entriesCount} {window.entriesCount === 1 ? 'ingreso' : 'ingresos'} ·{' '}
                {formatKgValue(window.deliveredKg)}
                {window.requestedKg !== null ? ` de ${formatKgValue(window.requestedKg)}` : ''} kg entregados
            </p>
            {window.outsideReason && (
                <Alert className="border-amber-500/40 text-amber-700 dark:text-amber-400">
                    <AlertTriangle />
                    <AlertDescription>
                        {DELIVERY_WINDOW_OUTSIDE_LABEL}: {window.outsideReason}
                    </AlertDescription>
                </Alert>
            )}
        </div>
    );
}

function ClientArrivalSection({
    owner,
    deliveries,
    deliveryWindow,
}: {
    owner: PlateClientOwner;
    deliveries: PlateClientDelivery[];
    deliveryWindow: PlateDeliveryWindow | null;
}) {
    return (
        <section className="grid gap-2">
            <h3 className="flex flex-wrap items-center gap-2 text-sm font-medium">
                Entregas del cliente
                <Badge variant="outline">Flota de {owner.name}</Badge>
            </h3>
            {deliveryWindow && <DeliveryWindowBlock window={deliveryWindow} />}
            {deliveries.length === 0 && !deliveryWindow && (
                <p className="text-sm text-muted-foreground">No hay entrega programada para este vehículo.</p>
            )}
            {deliveries.length > 0 && (
                <ul className="grid gap-1 text-sm">
                    {deliveries.map((delivery) => (
                        <li key={delivery.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-2">
                            <span className="font-medium">{serviceTitle(delivery)}</span>
                            <span className="text-muted-foreground">
                                {formatDateOnly(delivery.serviceDate)}
                                {delivery.pickupTime ? ` · ${delivery.pickupTime}` : ''}
                            </span>
                            {delivery.overdue && <Badge variant="destructive">Entrega pendiente</Badge>}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

function LookupResult({
    result,
    canEnter,
    canExit,
    isOnline,
    opening,
    onOpenTrip,
    onShowInTable,
}: {
    result: PlateLookupResult;
    canEnter: boolean;
    canExit: boolean;
    isOnline: boolean;
    opening: boolean;
    onOpenTrip: (tripId: string) => void;
    onShowInTable: (plate: string) => void;
}) {
    const {
        vehicle,
        openTrip,
        pendingServices,
        upcomingServices,
        lastWeighing,
        history,
        clientOwner,
        clientDeliveries,
        deliveryWindow,
    } = result;
    const formatTicket = useTicketNumberFormatter();
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const effectiveId =
        pendingServices.length === 1
            ? pendingServices[0].id
            : pendingServices.some((service) => service.id === selectedId)
              ? selectedId
              : null;
    const selected = pendingServices.find((service) => service.id === effectiveId) ?? null;

    const queryClient = useQueryClient();
    const arrival = useMutation({
        mutationFn: () =>
            apiClient.post<ClientArrivalResult>('/api/weighings/client-arrivals', {
                vehicleId: vehicle.id,
                manifestNumber: null,
            }),
        onSuccess: async (data) => {
            await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
            onOpenTrip(data.tripId);
        },
    });
    const canArriveAndWeigh =
        vehicle.isActive &&
        canEnter &&
        !!clientOwner &&
        (clientDeliveries.length > 0 || !!deliveryWindow) &&
        (!openTrip || (openTrip.status === 'PENDIENTE_INGRESO' && pendingServices.length === 0));
    const showEntry =
        vehicle.isActive &&
        canEnter &&
        openTrip?.status === 'PENDIENTE_INGRESO' &&
        pendingServices.length > 0 &&
        !canArriveAndWeigh;
    const showExit =
        vehicle.isActive && canExit && openTrip?.status === 'EN_PLANTA' && !tripUsesTare(openTrip);
    const exitReady = !!openTrip && (!!openTrip.unloadedAt || !openTrip.unloadConfirmationRequired);
    const nextStep = canArriveAndWeigh
        ? {
              title: 'Vehículo listo para ingresar',
              description: deliveryWindow?.outsideReason
                  ? `Se registra la llegada y se abre el pesaje lleno. ${DELIVERY_WINDOW_OUTSIDE_LABEL}: ${deliveryWindow.outsideReason}.`
                  : 'Se registra la llegada y se abre el pesaje lleno.',
          }
        : showEntry
          ? { title: 'Llegada registrada', description: 'Falta el pesaje lleno del vehículo.' }
          : showExit && openTrip
            ? exitReady
                ? {
                      title: 'Vehículo en planta',
                      description: openTrip.unloadedAt
                          ? 'Ya descargó. Falta el pesaje vacío.'
                          : 'Sus celdas no exigen confirmar la descarga. Falta el pesaje vacío.',
                  }
                : { title: 'Vehículo en planta', description: 'Falta confirmar la descarga en celda.' }
            : null;

    return (
        <div className="flex flex-col gap-5">
            <div className="grid gap-0.5">
                <p className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-lg font-semibold">{vehicle.plate}</span>
                    {vehicle.name && <span className="text-sm text-muted-foreground">{vehicle.name}</span>}
                    {!vehicle.requiresExitWeighing && <Badge variant="outline">Sin pesaje de salida</Badge>}
                    {vehicleNeedsTare(vehicle) && <Badge variant="destructive">Falta tara</Badge>}
                    {openTrip && <DisposalTripStatusBadge status={openTrip.status} />}
                    {openTrip && (
                        <UnloadPendingBadge
                            status={openTrip.status}
                            unloadedAt={openTrip.unloadedAt}
                            unloadConfirmationRequired={openTrip.unloadConfirmationRequired}
                        />
                    )}
                </p>
                <p className="text-sm text-muted-foreground">
                    {vehicle.vehicleTypeName ?? 'Sin tipo de vehículo'}
                    {vehicle.capacity && ` · Capacidad ${formatCapacity(vehicle.capacity)}`}
                </p>
                <p className="text-sm text-muted-foreground">
                    {openTrip?.driverName
                        ? `Conductor del viaje: ${openTrip.driverName}`
                        : 'Conductor del viaje: sin viaje abierto'}
                    {' · '}
                    Asignado al vehículo:{' '}
                    {vehicle.assignedDrivers.length > 0 ? vehicle.assignedDrivers.join(', ') : 'ninguno'}
                </p>
            </div>

            {!vehicle.isActive && (
                <Alert variant="destructive">
                    <AlertTriangle />
                    <AlertDescription>
                        El vehículo está inactivo. Se muestra la información, pero no se pueden registrar pesajes.
                    </AlertDescription>
                </Alert>
            )}

            {(canArriveAndWeigh || showEntry || showExit) && (
                <div className="grid gap-2 rounded-lg border bg-muted/30 p-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        {nextStep && (
                            <div className="grid gap-0.5">
                                <p className="text-sm font-medium">{nextStep.title}</p>
                                <p className="text-sm text-muted-foreground">{nextStep.description}</p>
                            </div>
                        )}
                        <div className="flex flex-wrap gap-2 *:w-full sm:*:w-auto">
                        {canArriveAndWeigh && (
                            <Button
                                type="button"
                                disabled={!isOnline || opening || arrival.isPending}
                                onClick={() => arrival.mutate()}
                            >
                                <LogIn />
                                {arrival.isPending ? 'Registrando…' : 'Registrar pesaje lleno'}
                            </Button>
                        )}
                        {showEntry && openTrip && (
                            <Button
                                type="button"
                                disabled={!isOnline || opening || !selected}
                                onClick={() => onOpenTrip(openTrip.id)}
                            >
                                <LogIn />
                                Registrar pesaje lleno
                            </Button>
                        )}
                        {showExit && openTrip && (
                            <Button type="button" disabled={!isOnline || opening} onClick={() => onOpenTrip(openTrip.id)}>
                                {exitReady ? <LogOut /> : <PackageCheck />}
                                {exitReady ? 'Registrar pesaje vacío' : 'Confirmar descarga'}
                            </Button>
                        )}
                        </div>
                    </div>
                    {showEntry && !selected && (
                        <p className="text-right text-xs text-muted-foreground">
                            Marca abajo el servicio que vas a pesar.
                        </p>
                    )}
                    {arrival.isError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {arrival.error instanceof Error
                                    ? arrival.error.message
                                    : 'No se pudo registrar la llegada.'}
                            </AlertDescription>
                        </Alert>
                    )}
                </div>
            )}

            <section className="grid gap-1 text-sm">
                <h3 className="font-medium">Tara y último pesaje</h3>
                <p className="tabular-nums">
                    Tara configurada:{' '}
                    {vehicle.tareWeight !== null ? formatWeightKg(vehicle.tareWeight) : 'Sin tara'}
                    {vehicle.requiresExitWeighing ? ' · requiere pesaje de salida' : ' · neto = entrada − tara'}
                </p>
                {lastWeighing ? (
                    <p className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                        <span>
                            {lastWeighing.netWeightMethod === 'ENTRADA_TARA' ? 'Tara usada' : 'Vacío'}:{' '}
                            {formatWeightKg(lastWeighing.tare)}
                        </span>
                        <span>Lleno: {formatWeightKg(lastWeighing.entryWeight)}</span>
                        <span>Neto: {formatWeightKg(lastWeighing.netWeight)}</span>
                        <span className="text-muted-foreground">
                            {formatDateOnly(lastWeighing.serviceDate)}
                            {lastWeighing.exitAt && ` ${formatWeighingTime(lastWeighing.exitAt)}`}
                            {lastWeighing.ticketNumber !== null && ` · Tiquete ${formatTicket(lastWeighing.ticketNumber)}`}
                        </span>
                    </p>
                ) : (
                    <p className="text-muted-foreground">Sin pesajes registrados.</p>
                )}
            </section>

            {clientOwner && (
                <ClientArrivalSection owner={clientOwner} deliveries={clientDeliveries} deliveryWindow={deliveryWindow} />
            )}

            <section className="grid gap-2">
                <h3 className="text-sm font-medium">Servicios pendientes de pesaje</h3>
                {pendingServices.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {openTrip?.status === 'EN_PLANTA'
                            ? exitReady
                                ? 'El vehículo está en planta, pendiente de pesaje vacío.'
                                : 'El vehículo está en planta, esperando la confirmación de descarga en celda.'
                            : 'Sin servicios pendientes para esta placa hoy.'}
                    </p>
                ) : (
                    <>
                        <RadioGroup
                            value={effectiveId ?? ''}
                            onValueChange={setSelectedId}
                            aria-label="Servicio pendiente"
                            className="gap-2"
                        >
                            {pendingServices.map((service) => (
                                <Label
                                    key={service.id}
                                    htmlFor={`plate-service-${service.id}`}
                                    className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-2 font-normal"
                                >
                                    <RadioGroupItem value={service.id} id={`plate-service-${service.id}`} />
                                    <span className="font-medium">{serviceTitle(service)}</span>
                                    <ParkEntryTypeBadge type={service.parkEntryType} />
                                    <span className="text-muted-foreground">{service.clientName ?? 'Sin cliente'}</span>
                                </Label>
                            ))}
                        </RadioGroup>
                        {selected ? (
                            <PendingServiceDetail service={selected} />
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                Marca un servicio para ver su información y habilitar el pesaje.
                            </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                            El pesaje cubre todos los servicios pendientes del vehículo.
                        </p>
                    </>
                )}
            </section>

            <UpcomingList services={upcomingServices} />

            <Collapsible>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <CollapsibleTrigger asChild>
                        <Button type="button" variant="ghost" size="sm" className="group">
                            Historial de pesajes ({history.length})
                            <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" />
                        </Button>
                    </CollapsibleTrigger>
                    <Button type="button" variant="outline" size="sm" onClick={() => onShowInTable(vehicle.plate)}>
                        <Search />
                        Ver en la tabla
                    </Button>
                </div>
                <CollapsibleContent className="pt-2">
                    <HistoryRows items={history} />
                </CollapsibleContent>
            </Collapsible>
        </div>
    );
}

export function PlateLookupPanel({
    canEnter,
    canExit,
    isOnline,
    opening,
    onOpenTrip,
    onShowInTable,
}: {
    canEnter: boolean;
    canExit: boolean;
    isOnline: boolean;
    opening: boolean;
    onOpenTrip: (tripId: string) => void;
    onShowInTable: (plate: string) => void;
}) {
    const [input, setInput] = useState('');
    const [queriedPlate, setQueriedPlate] = useState('');
    const [open, setOpen] = useState(false);

    const lookup = useQuery({
        queryKey: weighingKeys.plateLookup(queriedPlate),
        queryFn: () =>
            apiClient.get<PlateLookupResult>(`/api/weighings/plate-lookup?plate=${encodeURIComponent(queriedPlate)}`),
        enabled: open && queriedPlate.length > 0 && isOnline,
        retry: false,
        staleTime: 0,
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        const plate = normalizePlate(input);
        if (!plate) return;
        setInput(plate);
        setQueriedPlate(plate);
        setOpen(true);
    }

    function handleOpenChange(next: boolean) {
        setOpen(next);
        if (!next) setQueriedPlate('');
    }

    function closeThen(action: () => void) {
        setOpen(false);
        setQueriedPlate('');
        action();
    }

    return (
        <>
            <section className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Truck className="size-5" aria-hidden="true" />
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <h2 className="text-lg font-semibold text-foreground">Registrar pesaje</h2>
                        <p className="text-sm text-muted-foreground">
                            Consulta el vehículo por placa para registrar entrada, salida o confirmar la descarga.
                        </p>
                    </div>
                </div>
                <form
                    onSubmit={handleSubmit}
                    className="flex flex-wrap items-end gap-2"
                    role="search"
                    aria-label="Consultar placa"
                >
                    <div className="flex w-full flex-col gap-1.5 sm:w-64">
                        <Label htmlFor="plate-lookup-input">Placa del vehículo</Label>
                        <Input
                            id="plate-lookup-input"
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={20}
                            placeholder="ABC123"
                            className="h-9 font-mono uppercase"
                            value={input}
                            onChange={(event) => setInput(event.target.value.toUpperCase())}
                        />
                    </div>
                    <OnlineButton type="submit" disabled={!isOnline || input.trim().length === 0}>
                        <Search />
                        Consultar placa
                    </OnlineButton>
                </form>
                {!isOnline && <p className="text-sm text-muted-foreground">La consulta requiere conexión.</p>}
            </section>

            <ResponsiveDialog open={open} onOpenChange={handleOpenChange}>
                <ResponsiveDialogContent size="wide" fixedChrome>
                    <DialogHeader className="shrink-0 gap-1 border-b px-4 pt-4 pr-12 pb-3">
                        <DialogTitle>
                            Consulta de placa <span className="font-mono">{queriedPlate}</span>
                        </DialogTitle>
                        <DialogDescription>
                            Información del vehículo, sus servicios pendientes y su historial de pesajes.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
                        {lookup.isFetching && !lookup.data && <Skeleton className="h-48 w-full" />}
                        {lookup.isError && (
                            <Alert variant="destructive">
                                <AlertCircle />
                                <AlertDescription>
                                    {lookup.error instanceof Error
                                        ? lookup.error.message
                                        : 'No se pudo consultar la placa.'}
                                </AlertDescription>
                            </Alert>
                        )}
                        {lookup.data && !lookup.isError && (
                            <LookupResult
                                key={`${lookup.data.vehicle.id}:${lookup.dataUpdatedAt}`}
                                result={lookup.data}
                                canEnter={canEnter}
                                canExit={canExit}
                                isOnline={isOnline}
                                opening={opening}
                                onOpenTrip={(tripId) => closeThen(() => onOpenTrip(tripId))}
                                onShowInTable={(plate) => closeThen(() => onShowInTable(plate))}
                            />
                        )}
                    </div>
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </>
    );
}
