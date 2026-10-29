import { Suspense, lazy, useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    Client,
    ClientRecurringReference,
    CreateFixedRoute,
    CrewMemberDraft,
    DisposalSite,
    FixedRoute,
    WeekdayCode,
    Zone,
} from '@repo/shared';
import { WEEKDAY_CODES } from '@repo/shared';
import { AlertCircle, AlertTriangle, ChevronDown, ChevronUp, MapPin, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
const LocationPinMap = lazy(() =>
    import('@/components/LocationPinMap').then((m) => ({ default: m.LocationPinMap })),
);
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { schedulingKeys } from '../api/query-keys';
import { useDrivers, useFixedRouteWasteTypeOptions, useVehicles } from '../api/hooks';
import { todayInBogota } from '@/lib/date-only';
import { WasteTypeMultiSelect } from './WasteTypeMultiSelect';
import { useClientReference } from '../integration/client-reference';
import { useClientsOverdueCount } from '../integration/client-cartera';
import { assignmentToast } from '../lib/assignment-toast';
import { CrewEditor } from './CrewEditor';
import { VehicleDocsBadge } from './VehicleDocsBadge';
import { ClientCarteraNotice } from './ClientCarteraNotice';
import { CreateDriverButton } from './CreateDriverButton';
import { useOnlineStatus } from '../../../hooks/use-online-status';

type ClientsResponse = { items: Client[]; total: number };
type StopDraft = {
    clientId: string;
    lat: number | null;
    lng: number | null;
    address: string;
    addressTouched: boolean;
    wasteTypeIds: string[];
    wasteTypesSynced: boolean;
};

function StopWasteTypesField({
    stop,
    date,
    onChange,
    onSync,
}: {
    stop: StopDraft;
    date: string;
    onChange: (wasteTypeIds: string[]) => void;
    onSync: (wasteTypeIds: string[]) => void;
}) {
    const query = useFixedRouteWasteTypeOptions(stop.clientId, date);
    const options = query.data?.items;
    const source = query.data?.source;

    useEffect(() => {
        if (!options) return;
        const valid = stop.wasteTypeIds.filter((id) => options.some((option) => option.id === id));
        if (!stop.wasteTypesSynced && valid.length === 0 && source === 'TARIFA') {
            onSync(options.map((option) => option.id));
            return;
        }
        if (!stop.wasteTypesSynced || valid.length !== stop.wasteTypeIds.length) onSync(valid);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [options, source]);

    const fieldId = `stop-waste-types-${stop.clientId}`;
    const missing = !!options && stop.wasteTypeIds.length === 0;

    return (
        <div className="grid gap-2 px-3 pb-3">
            <Label htmlFor={fieldId}>Tipos de residuo</Label>
            <WasteTypeMultiSelect
                id={fieldId}
                options={options ?? []}
                value={stop.wasteTypeIds}
                onChange={onChange}
                loading={query.isPending}
                describedBy={`${fieldId}-hint`}
                maxVisibleChips={3}
            />
            <div id={`${fieldId}-hint`} className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                {query.isError ? (
                    <p className="text-destructive">No se pudieron cargar los tipos de residuo del cliente.</p>
                ) : source === 'CATALOGO' ? (
                    <p className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                        El cliente no tiene tarifas con tipo de residuo vigentes. Elige del catálogo general.
                    </p>
                ) : source === 'TARIFA' ? (
                    <p>Solo se listan los tipos de las tarifas vigentes del cliente.</p>
                ) : null}
                {missing && <p className="text-destructive">Selecciona al menos un tipo de residuo.</p>}
            </div>
        </div>
    );
}

function StopAddressField({
    stop,
    onChange,
    onPrefill,
}: {
    stop: StopDraft;
    onChange: (address: string) => void;
    onPrefill: (address: string) => void;
}) {
    const { data: reference } = useClientReference(stop.clientId);
    const suggestedAddress = (reference?.clientAddress?.trim() || reference?.address?.trim()) ?? '';

    useEffect(() => {
        if (!stop.addressTouched && stop.address === '' && suggestedAddress) {
            onPrefill(suggestedAddress);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [suggestedAddress, stop.addressTouched, stop.address]);

    const hasPin = stop.lat !== null && stop.lng !== null;
    const hasEstimate = reference?.lat != null && reference?.lng != null;
    const prefilledNote =
        !stop.addressTouched && stop.address !== ''
            ? stop.address === reference?.address?.trim() && stop.address !== reference?.clientAddress?.trim()
                ? 'Precargada con la dirección de la última solicitud del cliente.'
                : 'Precargada con la dirección del cliente.'
            : null;

    return (
        <div className="grid gap-2 px-3 pb-3">
            <Label htmlFor={`stop-address-${stop.clientId}`}>Dirección</Label>
            <Input
                id={`stop-address-${stop.clientId}`}
                value={stop.address}
                maxLength={300}
                aria-describedby={`stop-address-${stop.clientId}-hint`}
                onChange={(e) => onChange(e.target.value)}
            />
            <div id={`stop-address-${stop.clientId}-hint`} className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                {prefilledNote && <p>{prefilledNote}</p>}
                {hasPin ? (
                    <p>Ubicación en el mapa: fijada en esta parada.</p>
                ) : hasEstimate ? (
                    <p>Ubicación en el mapa: aproximada, tomada de la última solicitud. Abre «Ubicar» para fijarla.</p>
                ) : (
                    <p className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                        Ubicación en el mapa: sin ubicar. No aparecerá en el mapa hasta que la ubiques en «Ubicar».
                    </p>
                )}
            </div>
        </div>
    );
}

function StopLocationEditor({
    stop,
    onChange,
    onApplyRecurrence,
}: {
    stop: StopDraft;
    onChange: (lat: number, lng: number) => void;
    onApplyRecurrence: (reference: ClientRecurringReference) => void;
}) {
    const { data: reference, error } = useClientReference(stop.clientId);
    const prefilled = reference?.lat != null && reference?.lng != null;
    const hasRequestData =
        !!reference &&
        (reference.weekdays.length > 0 ||
            !!reference.startDate ||
            !!reference.frequencyLabel ||
            !!reference.address);

    useEffect(() => {
        if (stop.lat === null && stop.lng === null && prefilled) {
            onChange(reference!.lat as number, reference!.lng as number);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [prefilled]);

    return (
        <div className="flex flex-col gap-2 px-3 pb-3">
            {error && (
                <p className="text-xs text-muted-foreground">
                    No se pudo cargar la referencia ({(error as ApiError).message ?? 'sin permiso'}).
                </p>
            )}
            {!error && !hasRequestData && (
                <p className="text-xs text-muted-foreground">Sin recolecciones registradas para este cliente.</p>
            )}
            {!error && reference && hasRequestData && (
                <div className="flex flex-wrap items-center gap-2">
                    <p className="flex-1 text-xs text-muted-foreground">
                        Referencia: {reference.address ?? 'sin dirección'}
                        {reference.frequencyLabel && ` · ${reference.frequencyLabel}`}
                        {reference.weekdays.length > 0 && ` · Días habituales: ${reference.weekdays.join(', ')}`}
                    </p>
                    {(reference.weekdays.length > 0 || reference.startDate) && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onApplyRecurrence(reference)}
                        >
                            Usar esta recurrencia
                        </Button>
                    )}
                </div>
            )}
            <Suspense fallback={<div className="h-64 w-full animate-pulse rounded-md bg-muted" />}>
                <LocationPinMap lat={stop.lat} lng={stop.lng} onChange={onChange} />
            </Suspense>
            <p className="text-xs text-muted-foreground">
                Haz clic en el mapa para ubicar la parada, o arrastra el pin para ajustarla. El pin define dónde
                aparece la parada en el mapa de la ruta, en la ruta planeada y en el portal del conductor. Si la parada
                no tenía pin, al abrir este panel se precarga con la ubicación de la última solicitud del cliente; al
                guardar, queda fijada.
            </p>
        </div>
    );
}

export function FixedRouteForm({ fixedRoute, onDone }: { fixedRoute?: FixedRoute; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<{
        vehicleId: string;
        driverId: string;
        disposalSiteId: string | null;
        zoneId: string | null;
        name: string;
        weekdays: WeekdayCode[];
        startDate: string;
        endDate: string;
        stops: StopDraft[];
        crew: CrewMemberDraft[];
    }>(
        fixedRoute
            ? {
                vehicleId: fixedRoute.vehicleId,
                driverId: fixedRoute.driverId,
                disposalSiteId: fixedRoute.disposalSiteId,
                zoneId: fixedRoute.zoneId,
                name: fixedRoute.name ?? '',
                weekdays: fixedRoute.weekdays as WeekdayCode[],
                startDate: fixedRoute.startDate?.slice(0, 10) ?? '',
                endDate: fixedRoute.endDate?.slice(0, 10) ?? '',
                stops: fixedRoute.stops.map((stop) => ({
                    clientId: stop.clientId,
                    lat: stop.lat,
                    lng: stop.lng,
                    address: stop.address ?? '',
                    addressTouched: !!stop.address,
                    wasteTypeIds: (stop.wasteTypes ?? []).map((wasteType) => wasteType.id),
                    wasteTypesSynced: (stop.wasteTypes ?? []).length > 0,
                })),
                crew: fixedRoute.crew.map((m) => ({
                    name: m.name,
                    documentNumber: m.documentNumber,
                    role: m.role,
                })),
            }
            : {
                vehicleId: '',
                driverId: '',
                disposalSiteId: null,
                zoneId: null,
                name: '',
                weekdays: [] as WeekdayCode[],
                startDate: '',
                endDate: '',
                stops: [],
                crew: [],
            },
    );
    const [selectedClientsById, setSelectedClientsById] = useState<Record<string, Client>>({});
    const [clientSearch, setClientSearch] = useState('');
    const [expandedStopClientId, setExpandedStopClientId] = useState<string | null>(null);

    // Editing an existing route: the selected clients aren't necessarily in the
    // current search results, so their names must be fetched once up front.
    useEffect(() => {
        if (!fixedRoute) return;
        const missing = fixedRoute.stops.map((stop) => stop.clientId).filter((id) => !(id in selectedClientsById));
        if (missing.length === 0) return;
        Promise.all(missing.map((id) => apiClient.get<Client>(`/api/clients/${id}`))).then((clients) => {
            setSelectedClientsById((current) => {
                const next = { ...current };
                for (const client of clients) next[client.id] = client;
                return next;
            });
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fixedRoute]);

    const { data: vehicles } = useVehicles();
    const { data: drivers } = useDrivers();

    const { data: disposalSites } = useQuery({
        queryKey: ['disposal-sites'] as const,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
    });

    const { data: zones } = useQuery({
        queryKey: ['zones'] as const,
        queryFn: () => apiClient.get<Zone[]>('/api/zones'),
    });

    const { data: clientsData, isPending: clientsPending } = useQuery({
        queryKey: ['clients-picker', clientSearch] as const,
        queryFn: () =>
            apiClient.get<ClientsResponse>(`/api/clients?search=${encodeURIComponent(clientSearch)}&limit=50`),
    });
    const clients = clientsData?.items ?? [];

    const save = useMutation({
        mutationFn: async () => {
            const dto: CreateFixedRoute = {
                vehicleId: form.vehicleId,
                driverId: form.driverId,
                disposalSiteId: form.disposalSiteId,
                zoneId: form.zoneId,
                name: form.name,
                weekdays: form.weekdays,
                startDate: form.startDate || null,
                endDate: form.endDate || null,
                stops: form.stops.map((stop) => ({
                    clientId: stop.clientId,
                    lat: stop.lat,
                    lng: stop.lng,
                    address: stop.address.trim() || null,
                    wasteTypeIds: stop.wasteTypeIds,
                })),
                crew: form.crew,
            };
            if (fixedRoute) {
                return apiClient.patchWithMeta<FixedRoute>(`/api/fixed-routes/${fixedRoute.id}`, dto);
            }
            return apiClient.postWithMeta<FixedRoute>('/api/fixed-routes', dto);
        },
        onSuccess: async ({ meta }) => {
            assignmentToast(fixedRoute ? 'Ruta fija actualizada.' : 'Ruta fija creada.', meta?.notification);
            for (const warning of meta?.contractWarnings ?? []) {
                toast.warning(warning, { duration: 12000 });
            }
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.fixedRoutes() });
            onDone();
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo guardar la ruta fija.');
        },
    });

    function toggleWeekday(day: WeekdayCode) {
        setForm((current) => ({
            ...current,
            weekdays: current.weekdays.includes(day)
                ? current.weekdays.filter((d) => d !== day)
                : [...current.weekdays, day],
        }));
    }

    function applyRecurrence(reference: ClientRecurringReference) {
        const weekdays = reference.weekdays.filter((day): day is WeekdayCode =>
            (WEEKDAY_CODES as readonly string[]).includes(day),
        );
        setForm((current) => ({
            ...current,
            weekdays: weekdays.length > 0 ? weekdays : current.weekdays,
            startDate: reference.startDate ?? current.startDate,
        }));
        toast.success('Recurrencia aplicada desde la solicitud del cliente.');
    }

    function isSelected(clientId: string) {
        return form.stops.some((stop) => stop.clientId === clientId);
    }

    function toggleClient(client: Client) {
        setForm((current) => {
            if (current.stops.some((stop) => stop.clientId === client.id)) {
                return {
                    ...current,
                    stops: current.stops.filter((stop) => stop.clientId !== client.id),
                };
            }
            return {
                ...current,
                stops: [
                    ...current.stops,
                    {
                        clientId: client.id,
                        lat: null,
                        lng: null,
                        address: client.address?.trim() ?? '',
                        addressTouched: false,
                        wasteTypeIds: [],
                        wasteTypesSynced: false,
                    },
                ],
            };
        });
        setSelectedClientsById((current) => ({ ...current, [client.id]: client }));
    }

    function removeStop(clientId: string) {
        setForm((current) => ({
            ...current,
            stops: current.stops.filter((stop) => stop.clientId !== clientId),
        }));
    }

    function moveStop(index: number, direction: -1 | 1) {
        setForm((current) => {
            const target = index + direction;
            if (target < 0 || target >= current.stops.length) return current;
            const stops = [...current.stops];
            [stops[index], stops[target]] = [stops[target], stops[index]];
            return { ...current, stops };
        });
    }

    function setStopLocation(clientId: string, lat: number, lng: number) {
        setForm((current) => ({
            ...current,
            stops: current.stops.map((stop) => (stop.clientId === clientId ? { ...stop, lat, lng } : stop)),
        }));
    }

    function setStopAddress(clientId: string, address: string) {
        setForm((current) => ({
            ...current,
            stops: current.stops.map((stop) =>
                stop.clientId === clientId ? { ...stop, address, addressTouched: true } : stop,
            ),
        }));
    }

    function prefillStopAddress(clientId: string, address: string) {
        setForm((current) => ({
            ...current,
            stops: current.stops.map((stop) =>
                stop.clientId === clientId && !stop.addressTouched && stop.address === ''
                    ? { ...stop, address }
                    : stop,
            ),
        }));
    }

    function setStopWasteTypes(clientId: string, wasteTypeIds: string[]) {
        setForm((current) => ({
            ...current,
            stops: current.stops.map((stop) =>
                stop.clientId === clientId ? { ...stop, wasteTypeIds, wasteTypesSynced: true } : stop,
            ),
        }));
    }

    const overdueStopsCount = useClientsOverdueCount(form.stops.map((stop) => stop.clientId));
    const today = todayInBogota();
    const wasteTypesDate = form.startDate && form.startDate > today ? form.startDate : today;
    const stopsMissingWasteTypes = form.stops.some((stop) => stop.wasteTypeIds.length === 0);

    const dateRangeInvalid = Boolean(form.startDate && form.endDate && form.endDate < form.startDate);

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (dateRangeInvalid) return;
        save.mutate();
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
            <div className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                        <Label htmlFor="route-vehicle">Vehículo</Label>
                        <Select
                            value={form.vehicleId || undefined}
                            onValueChange={(value) => setForm({ ...form, vehicleId: value })}
                        >
                            <SelectTrigger id="route-vehicle" className="w-full">
                                <SelectValue placeholder="Selecciona un vehículo" />
                            </SelectTrigger>
                            <SelectContent>
                                {vehicles
                                    ?.filter((vehicle) => vehicle.isActive)
                                    .map((vehicle) => (
                                        <SelectItem key={vehicle.id} value={vehicle.id}>
                                            <span className="flex items-center gap-2">
                                                <span>
                                                    {vehicle.plate}
                                                    {vehicle.name ? ` — ${vehicle.name}` : ''}
                                                </span>
                                                <VehicleDocsBadge documents={vehicle.documents} />
                                            </span>
                                        </SelectItem>
                                    ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="route-name">Nombre (opcional)</Label>
                        <Input
                            id="route-name"
                            value={form.name ?? ''}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="route-zone">Zona (opcional)</Label>
                        <Select
                            value={form.zoneId ?? 'none'}
                            onValueChange={(value) => setForm({ ...form, zoneId: value === 'none' ? null : value })}
                        >
                            <SelectTrigger id="route-zone" className="w-full">
                                <SelectValue placeholder="Sin zona asignada" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">Sin zona asignada</SelectItem>
                                {zones
                                    ?.filter((zone) => zone.active || zone.id === form.zoneId)
                                    .map((zone) => (
                                        <SelectItem key={zone.id} value={zone.id}>
                                            {zone.name}
                                        </SelectItem>
                                    ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="route-disposal-site">Destino (opcional)</Label>
                        <Select
                            value={form.disposalSiteId ?? 'none'}
                            onValueChange={(value) =>
                                setForm({ ...form, disposalSiteId: value === 'none' ? null : value })
                            }
                        >
                            <SelectTrigger id="route-disposal-site" className="w-full">
                                <SelectValue placeholder="Sin destino asignado" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">Sin destino asignado</SelectItem>
                                {disposalSites
                                    ?.filter((site) => site.active)
                                    .map((site) => (
                                        <SelectItem key={site.id} value={site.id}>
                                            {site.name}
                                        </SelectItem>
                                    ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <div className="grid gap-2">
                    <Label>Días de la semana</Label>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                        {WEEKDAY_CODES.map((day) => {
                            const active = form.weekdays.includes(day);
                            return (
                                <label
                                    key={day}
                                    className={`flex cursor-pointer items-center justify-center rounded-md border px-2 py-1.5 text-sm ${active ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
                                        }`}
                                >
                                    <input
                                        type="checkbox"
                                        className="sr-only"
                                        checked={active}
                                        onChange={() => toggleWeekday(day)}
                                    />
                                    {day}
                                </label>
                            );
                        })}
                    </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                        <Label htmlFor="route-start-date">Inicio de operación (opcional)</Label>
                        <DatePicker
                            id="route-start-date"
                            value={form.startDate}
                            placeholder="Sin fecha de inicio"
                            aria-describedby="route-start-date-help"
                            onChange={(value) => setForm({ ...form, startDate: value ?? '' })}
                        />
                        <p id="route-start-date-help" className="text-xs text-muted-foreground">
                            Si lo dejas vacío, la ruta ya está operando.
                        </p>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="route-end-date">Fin de operación (opcional)</Label>
                        <DatePicker
                            id="route-end-date"
                            value={form.endDate}
                            placeholder="Sin fecha de cierre"
                            aria-invalid={dateRangeInvalid || undefined}
                            aria-describedby={
                                dateRangeInvalid ? 'route-end-date-help route-end-date-error' : 'route-end-date-help'
                            }
                            onChange={(value) => setForm({ ...form, endDate: value ?? '' })}
                        />
                        <p id="route-end-date-help" className="text-xs text-muted-foreground">
                            Si lo dejas vacío, la ruta no tiene fecha de cierre.
                        </p>
                        {dateRangeInvalid && (
                            <p id="route-end-date-error" className="text-xs text-destructive">
                                La fecha de fin no puede ser anterior a la de inicio.
                            </p>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground sm:col-span-2">
                        Antes del inicio o después del fin, la ruta no genera servicios en la programación semanal.
                        Por ejemplo, si el inicio es el 1 de marzo y el fin el 31 de mayo, la ruta solo aparecerá en
                        la programación de esas fechas.
                    </p>
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="route-driver">Conductor</Label>
                    <div className="flex gap-2">
                        <Select
                            value={form.driverId || undefined}
                            onValueChange={(value) => setForm({ ...form, driverId: value })}
                        >
                            <SelectTrigger id="route-driver" className="w-full">
                                <SelectValue placeholder="Seleccionar conductor" />
                            </SelectTrigger>
                            <SelectContent>
                                {drivers
                                    ?.filter((driver) => driver.isActive)
                                    .map((driver) => (
                                        <SelectItem key={driver.id} value={driver.id}>
                                            {driver.name}
                                        </SelectItem>
                                    ))}
                            </SelectContent>
                        </Select>
                        <CreateDriverButton
                            onCreated={(driver) => setForm({ ...form, driverId: driver.id })}
                        />
                    </div>
                </div>

                <CrewEditor crew={form.crew} onChange={(crew) => setForm({ ...form, crew })} />

                <div className="grid gap-2">
                    <Label>Paradas de la ruta ({form.stops.length})</Label>
                    <p className="text-xs text-muted-foreground">
                        La dirección de cada parada se muestra en la programación y al conductor; es solo texto y no
                        mueve el pin. El pin, en «Ubicar», define dónde aparece la parada en el mapa.
                    </p>
                    {overdueStopsCount > 0 && (
                        <Alert variant="warning">
                            <AlertTriangle />
                            <AlertDescription>
                                {overdueStopsCount === 1
                                    ? '1 parada tiene un cliente con cartera vencida en Siesa.'
                                    : `${overdueStopsCount} paradas tienen clientes con cartera vencida en Siesa.`}
                            </AlertDescription>
                        </Alert>
                    )}
                    {!!form.stops.length && (
                        <div className="rounded-md border border-border">
                            {form.stops.map((stop, index) => {
                                const client = selectedClientsById[stop.clientId];
                                const expanded = expandedStopClientId === stop.clientId;
                                const hasLocation = stop.lat !== null && stop.lng !== null;
                                return (
                                    <div key={stop.clientId} className="border-b border-border last:border-b-0">
                                        <div className="flex items-center gap-2 px-3 py-2 text-sm">
                                            <span className="w-5 text-center text-xs text-muted-foreground">
                                                {index + 1}
                                            </span>
                                            <span className="flex-1 truncate">{client?.name ?? stop.clientId}</span>
                                            <MapPin
                                                className={
                                                    hasLocation
                                                        ? 'size-4 text-primary'
                                                        : 'size-4 text-muted-foreground/40'
                                                }
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon-sm"
                                                disabled={index === 0}
                                                onClick={() => moveStop(index, -1)}
                                            >
                                                <ChevronUp />
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon-sm"
                                                disabled={index === form.stops.length - 1}
                                                onClick={() => moveStop(index, 1)}
                                            >
                                                <ChevronDown />
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setExpandedStopClientId(expanded ? null : stop.clientId)}
                                            >
                                                {expanded ? 'Ocultar' : 'Ubicar'}
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon-sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => removeStop(stop.clientId)}
                                            >
                                                <X />
                                            </Button>
                                        </div>
                                        <ClientCarteraNotice clientId={stop.clientId} className="mx-3 mb-2" />
                                        <StopAddressField
                                            stop={stop}
                                            onChange={(address) => setStopAddress(stop.clientId, address)}
                                            onPrefill={(address) => prefillStopAddress(stop.clientId, address)}
                                        />
                                        <StopWasteTypesField
                                            stop={stop}
                                            date={wasteTypesDate}
                                            onChange={(ids) => setStopWasteTypes(stop.clientId, ids)}
                                            onSync={(ids) => setStopWasteTypes(stop.clientId, ids)}
                                        />
                                        {expanded && (
                                            <StopLocationEditor
                                                stop={stop}
                                                onChange={(lat, lng) => setStopLocation(stop.clientId, lat, lng)}
                                                onApplyRecurrence={applyRecurrence}
                                            />
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    <Input
                        placeholder="Buscar cliente por nombre o documento…"
                        value={clientSearch}
                        onChange={(e) => setClientSearch(e.target.value)}
                    />
                    <div className="max-h-40 overflow-y-auto rounded-md border border-border">
                        {clientsPending && <p className="p-3 text-sm text-muted-foreground">Cargando clientes…</p>}
                        {!clientsPending && clients.length === 0 && (
                            <p className="p-3 text-sm text-muted-foreground">Sin resultados.</p>
                        )}
                        {clients.map((client) => (
                            <label
                                key={client.id}
                                className="relative flex cursor-pointer items-center gap-2 border-b border-border px-3 py-2 text-sm last:border-b-0 hover:bg-accent"
                            >
                                <Checkbox
                                    checked={isSelected(client.id)}
                                    onCheckedChange={() => toggleClient(client)}
                                />
                                <span className="flex-1">{client.name}</span>
                            </label>
                        ))}
                    </div>
                </div>
            </div>
            {save.error && (
                <Alert variant="destructive" role="alert">
                    <AlertCircle />
                    <AlertDescription>
                        {(save.error as ApiError).message ?? 'No se pudo guardar la ruta fija.'}
                    </AlertDescription>
                </Alert>
            )}
            <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="ghost" onClick={onDone}>
                    Cancelar
                </Button>
                <Button
                    type="submit"
                    disabled={
                        save.isPending ||
                        !isOnline ||
                        dateRangeInvalid ||
                        !form.vehicleId ||
                        !form.driverId ||
                        form.weekdays.length === 0 ||
                        form.stops.length === 0 ||
                        stopsMissingWasteTypes
                    }
                >
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </Button>
            </div>
        </form>
    );
}
