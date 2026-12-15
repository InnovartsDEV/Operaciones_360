import { Suspense, lazy, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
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
import { WEEKDAY_CODES, vehicleLabel } from '@repo/shared';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { AlertCircle, AlertTriangle, ChevronDown, ChevronUp, MapPin, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Stepper, type StepperStep } from '@/components/stepper';
import { schedulingKeys } from '../api/query-keys';
import {
    useDrivers,
    useFixedRouteWasteTypePages,
    useFixedRouteWasteTypeSelection,
    useFixedRouteWasteTypeSelectionByClient,
    useVehicles,
} from '../api/hooks';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { todayInBogota } from '@/lib/date-only';
import { WasteTypeMultiSelect, type WasteTypeOption } from './WasteTypeMultiSelect';
import { useClientReference } from '../integration/client-reference';
import { useClientsOverdueCount } from '../integration/client-cartera';
import { assignmentToast } from '../lib/assignment-toast';
import { CrewEditor } from './CrewEditor';
import { VehicleDocsBadge } from './VehicleDocsBadge';
import { ClientCarteraNotice } from './ClientCarteraNotice';
import { CreateDriverButton } from './CreateDriverButton';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { useBusinessTerms } from '../../../../lib/business-terms';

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

type StepId = 'general' | 'crew' | 'stops' | 'review';

const STEPS: { id: StepId; label: string; title: string; description: string }[] = [
    {
        id: 'general',
        label: 'Configuración',
        title: 'Configuración de la ruta',
        description: 'Define el vehículo, los días de operación y el destino de la ruta.',
    },
    {
        id: 'crew',
        label: 'Conductor y tripulación',
        title: 'Conductor y tripulación',
        description: 'Asigna un conductor y, si aplica, la tripulación que acompaña la ruta.',
    },
    {
        id: 'stops',
        label: 'Paradas',
        title: 'Paradas y clientes',
        description: 'Agrega los clientes de la ruta, su dirección, tipos de residuo y ubicación en el mapa.',
    },
    {
        id: 'review',
        label: 'Revisión',
        title: 'Revisión final',
        description: 'Revisa la configuración y guarda la ruta fija.',
    },
];

function formatDateLabel(value: string | null) {
    if (!value) return null;
    return format(new Date(`${value.slice(0, 10)}T00:00:00`), 'PPP', { locale: es });
}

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
    const terms = useBusinessTerms();
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search.trim(), 300);
    const selection = useFixedRouteWasteTypeSelection(stop.clientId, date, stop.wasteTypeIds);
    const pages = useFixedRouteWasteTypePages(stop.clientId, date, debouncedSearch, open);
    const source = selection.data?.source;
    const listed = useMemo(() => pages.data?.pages.flatMap((page) => page.items) ?? [], [pages.data]);
    const total = pages.data?.pages.at(-1)?.total ?? 0;
    const [known, setKnown] = useState<Record<string, WasteTypeOption>>({});
    const selectedOptions = stop.wasteTypeIds
        .map((id) => known[id] ?? selection.data?.items.find((item) => item.id === id) ?? listed.find((item) => item.id === id))
        .filter((option): option is WasteTypeOption => !!option);

    useEffect(() => {
        if (!selection.data || selection.isPlaceholderData) return;
        const valid = selection.data.items.map((item) => item.id);
        if (!stop.wasteTypesSynced && valid.length === 0 && selection.data.source === 'TARIFA') {
            if (selection.data.defaultIds.length > 0) onSync(selection.data.defaultIds);
            return;
        }
        if (!stop.wasteTypesSynced || valid.length !== stop.wasteTypeIds.length) {
            onSync(stop.wasteTypeIds.filter((id) => valid.includes(id)));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selection.data, selection.isPlaceholderData]);

    function change(ids: string[]) {
        const additions = Object.fromEntries(
            listed.filter((item) => ids.includes(item.id)).map((item) => [item.id, item]),
        );
        setKnown((current) => ({ ...current, ...additions }));
        onChange(ids);
    }

    const fieldId = `stop-waste-types-${stop.clientId}`;
    const missing = !!selection.data && stop.wasteTypeIds.length === 0;

    return (
        <div className="grid gap-2">
            <Label htmlFor={fieldId}>Tipos de {terms.item}</Label>
            <WasteTypeMultiSelect
                id={fieldId}
                options={listed}
                value={stop.wasteTypeIds}
                onChange={change}
                loading={selection.isPending}
                remote={{
                    search,
                    onSearchChange: setSearch,
                    total,
                    hasMore: !!pages.hasNextPage,
                    onLoadMore: () => pages.fetchNextPage(),
                    loadingMore: pages.isFetchingNextPage,
                    fetching: pages.isFetching,
                    onOpenChange: setOpen,
                    selectedOptions,
                }}
                describedBy={`${fieldId}-hint`}
                maxVisibleChips={3}
            />
            <div id={`${fieldId}-hint`} className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                {selection.isError || pages.isError ? (
                    <p className="text-destructive">No se pudieron cargar los tipos de {terms.item} del cliente.</p>
                ) : source === 'CATALOGO' ? (
                    <p className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                        El cliente no tiene tarifas con tipo de {terms.item} vigentes. Elige del catálogo general.
                    </p>
                ) : source === 'TARIFA' ? (
                    <p>Solo se listan los tipos de las tarifas vigentes del cliente.</p>
                ) : null}
                {missing && <p className="text-destructive">Selecciona al menos un tipo de {terms.item}.</p>}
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
        <div className="grid gap-2">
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
                    <p>Ubicación en el mapa: aproximada, tomada de la última solicitud. Ajusta el pin en el mapa.</p>
                ) : (
                    <p className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                        Ubicación en el mapa: sin ubicar. Marca el pin en el mapa.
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
        <div className="flex flex-col gap-2">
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
                Haz clic en el mapa o arrastra el pin para fijar la ubicación de la parada.
            </p>
        </div>
    );
}

function SummaryCard({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="grid gap-2 rounded-lg border border-border p-3">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
            <div className="grid gap-1 text-sm">{children}</div>
        </section>
    );
}

function SummaryRow({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className="text-right font-medium">{value}</span>
        </div>
    );
}

export function FixedRouteForm({
    fixedRoute,
    onDone,
    chrome = 'standalone',
}: {
    fixedRoute?: FixedRoute;
    onDone: () => void;
    chrome?: 'dialog' | 'standalone';
}) {
    const terms = useBusinessTerms();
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
    const [clientPickerOpen, setClientPickerOpen] = useState(false);
    const [selectedStopId, setSelectedStopId] = useState<string | null>(
        fixedRoute?.stops[0]?.clientId ?? null,
    );
    const [stepIndex, setStepIndex] = useState(0);
    const [showValidation, setShowValidation] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        scrollRef.current?.scrollTo({ top: 0 });
    }, [stepIndex]);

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
                disposalSiteId,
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
                return apiClient.patchWithMeta<FixedRoute>(`/api/route-templates/${fixedRoute.id}`, dto);
            }
            return apiClient.postWithMeta<FixedRoute>('/api/route-templates', dto);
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
        if (isSelected(client.id)) {
            removeStop(client.id);
            return;
        }
        setForm((current) => ({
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
        }));
        setSelectedClientsById((current) => ({ ...current, [client.id]: client }));
        setSelectedStopId(client.id);
    }

    function removeStop(clientId: string) {
        const remaining = form.stops.filter((stop) => stop.clientId !== clientId);
        setForm((current) => ({
            ...current,
            stops: current.stops.filter((stop) => stop.clientId !== clientId),
        }));
        if (selectedStopId === clientId) {
            setSelectedStopId(remaining[0]?.clientId ?? null);
        }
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
    const dateRangeInvalid = Boolean(form.startDate && form.endDate && form.endDate < form.startDate);

    const stopWasteTypeOptions = useFixedRouteWasteTypeSelectionByClient(form.stops, wasteTypesDate);
    const destination = useMemo(() => {
        const siteIds = new Set<string>();
        const withoutSite: string[] = [];
        for (const stop of form.stops) {
            const options = stopWasteTypeOptions.byClient[stop.clientId] ?? [];
            for (const wasteTypeId of stop.wasteTypeIds) {
                const option = options.find((item) => item.id === wasteTypeId);
                if (!option) continue;
                if (option.disposalSiteIds.length === 0) {
                    if (!withoutSite.includes(option.name)) withoutSite.push(option.name);
                    continue;
                }
                for (const siteId of option.disposalSiteIds) siteIds.add(siteId);
            }
        }
        return { siteIds: [...siteIds].sort(), withoutSite };
    }, [form.stops, stopWasteTypeOptions.byClient]);
    const disposalSiteId = !stopWasteTypeOptions.loaded || destination.siteIds.length === 0
        ? form.disposalSiteId
        : destination.siteIds.length === 1
          ? destination.siteIds[0]
          : form.disposalSiteId && destination.siteIds.includes(form.disposalSiteId)
            ? form.disposalSiteId
            : null;

    const destinationOptions = (disposalSites ?? []).filter((site) =>
        destination.siteIds.length > 0 ? destination.siteIds.includes(site.id) : site.active,
    );

    const issuesByStep = useMemo(() => {
        const general: string[] = [];
        if (!form.vehicleId) general.push('Selecciona un vehículo.');
        if (form.weekdays.length === 0) general.push('Selecciona al menos un día de la semana.');
        if (dateRangeInvalid) general.push('La fecha de fin no puede ser anterior a la de inicio.');

        const crew = form.driverId ? [] : ['Selecciona un conductor.'];

        const stops: string[] = [];
        if (form.stops.length === 0) {
            stops.push('Agrega al menos un cliente como parada.');
        }
        const missingWasteTypes = form.stops.filter((stop) => stop.wasteTypeIds.length === 0).length;
        if (missingWasteTypes > 0) {
            stops.push(
                missingWasteTypes === 1
                    ? `Asigna al menos un tipo de ${terms.item} a 1 parada.`
                    : `Asigna al menos un tipo de ${terms.item} a ${missingWasteTypes} paradas.`,
            );
        }

        return { general, crew, stops, review: [...general, ...crew, ...stops] };
    }, [form.vehicleId, form.weekdays, form.driverId, form.stops, dateRangeInvalid, terms.item]);

    const currentStep = STEPS[stepIndex];
    const currentIssues = issuesByStep[currentStep.id];
    const visibleIssues = stepIndex === STEPS.length - 1 || showValidation ? currentIssues : [];
    const selectedStop = form.stops.find((stop) => stop.clientId === selectedStopId) ?? null;

    function goToStep(index: number) {
        setShowValidation(false);
        setStepIndex(index);
    }

    function handleNext() {
        if (currentIssues.length > 0) {
            setShowValidation(true);
            return;
        }
        setShowValidation(false);
        setStepIndex((index) => Math.min(index + 1, STEPS.length - 1));
    }

    function handleBack() {
        setShowValidation(false);
        setStepIndex((index) => Math.max(index - 1, 0));
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (stepIndex < STEPS.length - 1) {
            handleNext();
            return;
        }
        if (issuesByStep.review.length > 0) {
            setShowValidation(true);
            return;
        }
        save.mutate();
    }

    const stepperSteps: StepperStep[] = STEPS.map((step, index) => ({
        label: step.label,
        state: index < stepIndex ? 'completed' : index === stepIndex ? 'active' : 'pending',
        onClick: index < stepIndex ? () => goToStep(index) : undefined,
    }));

    const selectedVehicle = vehicles?.find((vehicle) => vehicle.id === form.vehicleId);
    const selectedDriver = drivers?.find((driver) => driver.id === form.driverId);
    const selectedZone = zones?.find((zone) => zone.id === form.zoneId);
    const selectedSite = disposalSites?.find((site) => site.id === disposalSiteId);
    const stopsWithoutLocation = form.stops.filter((stop) => stop.lat === null || stop.lng === null).length;
    const startDateLabel = formatDateLabel(form.startDate);
    const endDateLabel = formatDateLabel(form.endDate);
    const validityLabel =
        startDateLabel && endDateLabel
            ? `${startDateLabel} — ${endDateLabel}`
            : startDateLabel
              ? `Desde ${startDateLabel}`
              : endDateLabel
                ? `Hasta ${endDateLabel}`
                : 'Sin límite de fechas';

    const stepContent = (() => {
        if (currentStep.id === 'general') {
            return (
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
                                value={disposalSiteId ?? 'none'}
                                onValueChange={(value) =>
                                    setForm({ ...form, disposalSiteId: value === 'none' ? null : value })
                                }
                            >
                                <SelectTrigger
                                    id="route-disposal-site"
                                    className="w-full"
                                    aria-describedby="route-disposal-site-hint"
                                >
                                    <SelectValue placeholder="Sin destino asignado" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">Sin destino asignado</SelectItem>
                                    {destinationOptions.map((site) => (
                                        <SelectItem key={site.id} value={site.id}>
                                            {site.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <div id="route-disposal-site-hint" className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                                {destination.siteIds.length === 1 ? (
                                    <p>Tomado del {terms.site} de los {terms.items} de las paradas.</p>
                                ) : destination.siteIds.length > 1 ? (
                                    <p className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                                        Los {terms.items} van a {destination.siteIds.length} destinos distintos. Elige el destino.
                                    </p>
                                ) : (
                                    <p>Se llena al elegir {terms.items} con {terms.site}.</p>
                                )}
                                {destination.withoutSite.length > 0 && (
                                    <p>Sin sitio de disposición configurado: {destination.withoutSite.join(', ')}.</p>
                                )}
                            </div>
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
                                        className={`flex cursor-pointer items-center justify-center rounded-md border px-2 py-1.5 text-sm ${active ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}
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
                            Fuera de estas fechas la ruta no genera servicios en la programación semanal.
                        </p>
                    </div>
                </div>
            );
        }

        if (currentStep.id === 'crew') {
            return (
                <div className="flex flex-col gap-4">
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

                    <CrewEditor
                        crew={form.crew}
                        onChange={(crew) => setForm({ ...form, crew })}
                        collapsibleAdd
                    />
                </div>
            );
        }

        if (currentStep.id === 'stops') {
            const selectedStopIndex = selectedStop
                ? form.stops.findIndex((stop) => stop.clientId === selectedStop.clientId)
                : -1;
            const selectedStopClient = selectedStop ? selectedClientsById[selectedStop.clientId] : undefined;

            return (
                <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-start">
                    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
                        <div className="flex items-center justify-between gap-2">
                            <Label>Paradas ({form.stops.length})</Label>
                            <Popover
                                open={clientPickerOpen}
                                onOpenChange={(open) => {
                                    setClientPickerOpen(open);
                                    if (!open) setClientSearch('');
                                }}
                            >
                                <PopoverTrigger asChild>
                                    <Button type="button" size="sm" variant="outline">
                                        <Plus />
                                        Agregar cliente
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] p-0">
                                    <div className="border-b border-border p-2">
                                        <Input
                                            placeholder="Buscar cliente por nombre o documento…"
                                            value={clientSearch}
                                            onChange={(e) => setClientSearch(e.target.value)}
                                            aria-label="Buscar cliente"
                                        />
                                    </div>
                                    <div className="max-h-64 overflow-y-auto">
                                        {clientsPending && (
                                            <p className="p-3 text-sm text-muted-foreground">Cargando clientes…</p>
                                        )}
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
                                                <span className="flex min-w-0 flex-1 flex-col">
                                                    <span className="truncate">{client.name}</span>
                                                    {client.documentNumber && (
                                                        <span className="text-xs text-muted-foreground">
                                                            {client.documentNumber}
                                                        </span>
                                                    )}
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                </PopoverContent>
                            </Popover>
                        </div>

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

                        {form.stops.length === 0 ? (
                            <p className="py-6 text-center text-sm text-muted-foreground">
                                Sin paradas. Agrega clientes para esta ruta.
                            </p>
                        ) : (
                            <div className="flex flex-col gap-1">
                                {form.stops.map((stop, index) => {
                                    const client = selectedClientsById[stop.clientId];
                                    const hasLocation = stop.lat !== null && stop.lng !== null;
                                    const selected = selectedStopId === stop.clientId;
                                    return (
                                        <div
                                            key={stop.clientId}
                                            className={cn(
                                                'flex items-center gap-1 rounded-md border px-2 py-1.5 text-sm',
                                                selected ? 'border-primary bg-primary/5' : 'border-border',
                                            )}
                                        >
                                            <button
                                                type="button"
                                                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                                onClick={() => setSelectedStopId(stop.clientId)}
                                            >
                                                <span className="w-4 shrink-0 text-center text-xs text-muted-foreground">
                                                    {index + 1}
                                                </span>
                                                <span className="truncate">{client?.name ?? stop.clientId}</span>
                                            </button>
                                            <span className="shrink-0 text-[11px] text-muted-foreground">
                                                {stop.wasteTypeIds.length} tipo(s)
                                            </span>
                                            <MapPin
                                                className={cn(
                                                    'size-3.5 shrink-0',
                                                    hasLocation ? 'text-primary' : 'text-muted-foreground/40',
                                                )}
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon-sm"
                                                disabled={index === 0}
                                                onClick={() => moveStop(index, -1)}
                                                aria-label="Subir parada"
                                            >
                                                <ChevronUp />
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon-sm"
                                                disabled={index === form.stops.length - 1}
                                                onClick={() => moveStop(index, 1)}
                                                aria-label="Bajar parada"
                                            >
                                                <ChevronDown />
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon-sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => removeStop(stop.clientId)}
                                                aria-label="Quitar parada"
                                            >
                                                <X />
                                            </Button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="rounded-lg border border-border p-4">
                        {selectedStop ? (
                            <div className="flex flex-col gap-4">
                                <div className="grid gap-1">
                                    <p className="text-sm font-medium">
                                        Parada {selectedStopIndex + 1}: {selectedStopClient?.name ?? selectedStop.clientId}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        Edita la dirección, los tipos de residuo y la ubicación de esta parada.
                                    </p>
                                </div>
                                <ClientCarteraNotice clientId={selectedStop.clientId} className="w-full" />
                                <StopAddressField
                                    stop={selectedStop}
                                    onChange={(address) => setStopAddress(selectedStop.clientId, address)}
                                    onPrefill={(address) => prefillStopAddress(selectedStop.clientId, address)}
                                />
                                <StopWasteTypesField
                                    stop={selectedStop}
                                    date={wasteTypesDate}
                                    onChange={(ids) => setStopWasteTypes(selectedStop.clientId, ids)}
                                    onSync={(ids) => setStopWasteTypes(selectedStop.clientId, ids)}
                                />
                                <div className="grid gap-2">
                                    <Label>Ubicación en el mapa</Label>
                                    <StopLocationEditor
                                        stop={selectedStop}
                                        onChange={(lat, lng) => setStopLocation(selectedStop.clientId, lat, lng)}
                                        onApplyRecurrence={applyRecurrence}
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="flex min-h-64 items-center justify-center rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                                {form.stops.length === 0
                                    ? 'Agrega un cliente para empezar a configurar las paradas.'
                                    : 'Selecciona una parada de la lista para editar su dirección, tipos de residuo y ubicación.'}
                            </div>
                        )}
                    </div>
                </div>
            );
        }

        return (
            <div className="flex flex-col gap-4">
                {destination.siteIds.length > 1 && !disposalSiteId && (
                    <Alert variant="warning">
                        <AlertTriangle />
                        <AlertDescription>
                            Los {terms.items} de las paradas van a {destination.siteIds.length} destinos distintos.
                            Elige un destino en Configuración.
                        </AlertDescription>
                    </Alert>
                )}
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
                {destination.withoutSite.length > 0 && (
                    <Alert variant="warning">
                        <AlertTriangle />
                        <AlertDescription>
                            Sin sitio de disposición configurado: {destination.withoutSite.join(', ')}.
                        </AlertDescription>
                    </Alert>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                    <SummaryCard title="Vehículo y ruta">
                        <SummaryRow
                            label="Vehículo"
                            value={selectedVehicle ? vehicleLabel(selectedVehicle) : 'Sin seleccionar'}
                        />
                        <SummaryRow label="Nombre" value={form.name.trim() || 'Sin nombre'} />
                        <SummaryRow label="Zona" value={selectedZone?.name ?? 'Sin zona asignada'} />
                        <SummaryRow
                            label="Destino"
                            value={
                                selectedSite?.name ??
                                (destination.siteIds.length > 0 ? 'Sin elegir' : 'Sin destino asignado')
                            }
                        />
                    </SummaryCard>

                    <SummaryCard title="Programación">
                        <SummaryRow label="Días" value={form.weekdays.join(', ') || 'Sin días'} />
                        <SummaryRow label="Vigencia" value={validityLabel} />
                    </SummaryCard>

                    <SummaryCard title="Conductor y tripulación">
                        <SummaryRow label="Conductor" value={selectedDriver?.name ?? 'Sin seleccionar'} />
                        <SummaryRow
                            label="Tripulación"
                            value={
                                form.crew.length === 1
                                    ? '1 tripulante'
                                    : `${form.crew.length} tripulantes`
                            }
                        />
                    </SummaryCard>

                    <SummaryCard title="Paradas y clientes">
                        <SummaryRow label="Paradas" value={String(form.stops.length)} />
                        <SummaryRow
                            label="Sin ubicación"
                            value={stopsWithoutLocation === 0 ? 'Todas ubicadas' : String(stopsWithoutLocation)}
                        />
                        {form.stops.length > 0 && (
                            <div className="mt-1 flex flex-col gap-0.5 border-t border-border pt-2 text-xs text-muted-foreground">
                                {form.stops.map((stop, index) => (
                                    <span key={stop.clientId} className="truncate">
                                        {index + 1}. {selectedClientsById[stop.clientId]?.name ?? stop.clientId}
                                    </span>
                                ))}
                            </div>
                        )}
                    </SummaryCard>
                </div>
            </div>
        );
    })();

    const body = (
        <div className="flex flex-col gap-4">
            <div className="grid gap-1">
                <h2 className="text-sm font-semibold text-foreground">{currentStep.title}</h2>
                <p className="text-xs text-muted-foreground">{currentStep.description}</p>
            </div>

            {visibleIssues.length > 0 && (
                <Alert variant="destructive" role="alert">
                    <AlertCircle />
                    <AlertDescription>
                        <div className="flex flex-col gap-1">
                            <span>
                                {stepIndex === STEPS.length - 1
                                    ? 'Revisa estos datos antes de guardar:'
                                    : 'Revisa estos datos antes de continuar:'}
                            </span>
                            {visibleIssues.map((issue) => (
                                <span key={issue}>- {issue}</span>
                            ))}
                        </div>
                    </AlertDescription>
                </Alert>
            )}

            {save.error && (
                <Alert variant="destructive" role="alert">
                    <AlertCircle />
                    <AlertDescription>
                        {(save.error as ApiError).message ?? 'No se pudo guardar la ruta fija.'}
                    </AlertDescription>
                </Alert>
            )}

            {stepContent}
        </div>
    );

    const footer = (
        <div
            className={
                chrome === 'dialog'
                    ? 'flex shrink-0 flex-wrap justify-end gap-2 border-t border-border bg-popover px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]'
                    : 'flex flex-wrap justify-end gap-2 border-t border-border pt-4'
            }
        >
            <Button type="button" variant="ghost" onClick={onDone}>
                Cancelar
            </Button>
            {stepIndex > 0 && (
                <Button type="button" variant="outline" onClick={handleBack}>
                    Atrás
                </Button>
            )}
            {stepIndex < STEPS.length - 1 ? (
                <Button type="button" onClick={handleNext}>
                    Siguiente
                </Button>
            ) : (
                <Button type="submit" disabled={save.isPending || !isOnline}>
                    {save.isPending ? 'Guardando…' : 'Guardar ruta fija'}
                </Button>
            )}
        </div>
    );

    if (chrome === 'dialog') {
        return (
            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                <div className="shrink-0 border-b border-border px-4 py-3">
                    <Stepper steps={stepperSteps} />
                </div>
                <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 [&_th]:static">
                    {body}
                </div>
                {footer}
            </form>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-xl border border-border p-4">
            <Stepper steps={stepperSteps} />
            <div className="flex flex-col gap-4">{body}</div>
            {footer}
        </form>
    );
}
