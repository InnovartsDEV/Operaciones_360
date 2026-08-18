import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    Client,
    CreateFixedRoute,
    DisposalSite,
    FixedRoute,
    Vehicle,
    WasteRequest,
    WeekdayCode,
} from '@repo/shared';
import { WEEKDAY_CODES } from '@repo/shared';
import { AlertCircle, ChevronDown, ChevronUp, MapPin, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { LocationPinMap } from '../LocationPinMap';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Checkbox } from '../ui/checkbox';
import { Alert, AlertDescription } from '../ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

export const fixedRoutesQueryKey = ['fixed-routes'] as const;

type ClientsResponse = { items: Client[]; total: number };
type WasteRequestsResponse = { items: WasteRequest[]; total: number };
type StopDraft = { clientId: string; lat: number | null; lng: number | null };

function useClientReference(clientId: string) {
    return useQuery({
        queryKey: ['waste-requests-reference', clientId],
        queryFn: () =>
            apiClient.get<WasteRequestsResponse>(
                `/api/waste-requests?clientId=${encodeURIComponent(clientId)}&limit=1`,
            ),
    });
}

function StopLocationEditor({ stop, onChange }: { stop: StopDraft; onChange: (lat: number, lng: number) => void }) {
    const { data, error } = useClientReference(stop.clientId);
    const reference = data?.items?.[0];
    const prefilled = reference?.pickupLat != null && reference?.pickupLng != null;

    useEffect(() => {
        if (stop.lat === null && stop.lng === null && prefilled) {
            onChange(reference!.pickupLat as number, reference!.pickupLng as number);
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
            {!error && !reference && (
                <p className="text-xs text-muted-foreground">Sin solicitudes registradas para este cliente.</p>
            )}
            {!error && reference && (
                <p className="text-xs text-muted-foreground">
                    Referencia: {reference.pickupAddress ?? 'sin dirección'}
                    {reference.pickupWeekdays.length > 0 &&
                        ` · Días habituales: ${reference.pickupWeekdays.join(', ')}`}
                </p>
            )}
            <LocationPinMap lat={stop.lat} lng={stop.lng} onChange={onChange} />
            <p className="text-xs text-muted-foreground">
                Haz clic en el mapa para ubicar la parada, o arrastra el pin para ajustarla.
            </p>
        </div>
    );
}

export function FixedRouteForm({ fixedRoute, onDone }: { fixedRoute?: FixedRoute; onDone: () => void }) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState<{
        vehicleId: string;
        disposalSiteId: string | null;
        name: string;
        weekdays: WeekdayCode[];
        stops: StopDraft[];
    }>(
        fixedRoute
            ? {
                  vehicleId: fixedRoute.vehicleId,
                  disposalSiteId: fixedRoute.disposalSiteId,
                  name: fixedRoute.name ?? '',
                  weekdays: fixedRoute.weekdays as WeekdayCode[],
                  stops: fixedRoute.stops.map((stop) => ({
                      clientId: stop.clientId,
                      lat: stop.lat,
                      lng: stop.lng,
                  })),
              }
            : {
                  vehicleId: '',
                  disposalSiteId: null,
                  name: '',
                  weekdays: [] as WeekdayCode[],
                  stops: [],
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

    const { data: vehicles } = useQuery({
        queryKey: ['vehicles'] as const,
        queryFn: () => apiClient.get<Vehicle[]>('/api/vehicles'),
    });

    const { data: disposalSites } = useQuery({
        queryKey: ['disposal-sites'] as const,
        queryFn: () => apiClient.get<DisposalSite[]>('/api/disposal-sites'),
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
                disposalSiteId: form.disposalSiteId,
                name: form.name,
                weekdays: form.weekdays,
                stops: form.stops,
            };
            if (fixedRoute) {
                return apiClient.patch<FixedRoute>(`/api/fixed-routes/${fixedRoute.id}`, dto);
            }
            return apiClient.post<FixedRoute>('/api/fixed-routes', dto);
        },
        onSuccess: async () => {
            toast.success(fixedRoute ? 'Ruta fija actualizada.' : 'Ruta fija creada.');
            await queryClient.invalidateQueries({ queryKey: fixedRoutesQueryKey });
            onDone();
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
                stops: [...current.stops, { clientId: client.id, lat: null, lng: null }],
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

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar la ruta fija.'}
                        </AlertDescription>
                    </Alert>
                )}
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
                                            {vehicle.plate}
                                            {vehicle.name ? ` — ${vehicle.name}` : ''}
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
                    <div className="grid gap-2 sm:col-span-2">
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
                                    className={`flex cursor-pointer items-center justify-center rounded-md border px-2 py-1.5 text-sm ${
                                        active ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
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

                <div className="grid gap-2">
                    <Label>Paradas de la ruta ({form.stops.length})</Label>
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
                                        {expanded && (
                                            <StopLocationEditor
                                                stop={stop}
                                                onChange={(lat, lng) => setStopLocation(stop.clientId, lat, lng)}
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
                                className="flex cursor-pointer items-center gap-2 border-b border-border px-3 py-2 text-sm last:border-b-0 hover:bg-accent"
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
            <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={onDone}>
                    Cancelar
                </Button>
                <Button
                    type="submit"
                    disabled={
                        save.isPending || !form.vehicleId || form.weekdays.length === 0 || form.stops.length === 0
                    }
                >
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </Button>
            </div>
        </form>
    );
}
