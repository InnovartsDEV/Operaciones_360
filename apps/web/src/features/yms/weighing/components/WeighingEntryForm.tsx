import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    CLIENT_WITHOUT_WASTE_TYPES_MESSAGE,
    DISPOSAL_ENTRY_BELOW_TARE_MESSAGE,
    DISPOSAL_OVER_CAPACITY_MESSAGE_PREFIX,
    HAZARDOUS_MANIFEST_MESSAGE,
    REQUIRED_FIELDS_MESSAGE,
    buildWeighingEntryDrafts,
    computeTripNetWeight,
    formatWeightInput,
    isHazardousWasteType,
    missingEntryDraftField,
    parseWeightInput,
    registerEntrySchema,
    vehicleNeedsTare,
    wasteTypeNotAllowedMessage,
    weightInputError,
    type Client,
    type CodeNameRef,
    type DisposalTrip,
    type RegisterEntry,
    type Scale,
    type TreatmentWithWasteTypes,
    DECLARED_KG_SOURCE_LABEL,
    type WeighingCatalogItem,
    type WeighingDeclaredKgSuggestion,
    type WeighingEntryDraft,
    type WeighingSuggestedTreatment,
    type WeighingTripDetail,
    DELIVERY_WINDOW_OUTSIDE_LABEL,
    type WeighingTripService,
    type WeighingWasteTypeOption,
} from '@repo/shared';
import { AlertTriangle, CircleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { formatDateOnly } from '../../../../lib/date-only';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { formatWeightKg, readScaleWeight, weighingKeys } from '../../../../lib/weighing';
import { presentTicket } from '../lib/weighing-ticket';
import { useParametersForType, WASTE_REQUEST_CATALOG_CODES } from '../../../../lib/waste-request-catalogs';
import { STALE } from '../../../../lib/query-config';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { useDebouncedValue } from '../../../../hooks/use-debounced-value';
import { useVehicle } from '../../../tms/scheduling';
import { Alert, AlertDescription, AlertTitle } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { SearchInput } from '../../../../components/search-input';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { GeneratorSelect } from '../../../../components/waste/generators/GeneratorSelect';
import { treatmentsQueryKey } from '../../../../lib/treatment-query-keys';
import { cn } from '../../../../lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { WasteTypeSelect } from '../../../tms/items/components/WasteTypeSelect';
import { WasteTypeCombobox } from '../../../tms/items/components/WasteTypeCombobox';
import { FieldError, ScaleSelectField, WeightField } from './weighing-fields';
import { WeighingDialogFrame } from './weighing-dialog-frame';
import { Badge } from '../../../../components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../../components/ui/tooltip';
import { OnlineButton } from '@/components/OnlineButton';

type ClientChoice = { id: string; name: string; documentNumber: string | null; address: string | null };

type ClientsResponse = { items: Client[]; total: number };

const DRAFT_FIELD_MESSAGE: Record<NonNullable<ReturnType<typeof missingEntryDraftField>>, string> = {
    wasteTypeId: 'Selecciona el residuo.',
    generatorId: 'Selecciona el generador.',
    treatmentId: 'Selecciona el tratamiento.',
    manifestNumber: `${HAZARDOUS_MANIFEST_MESSAGE}.`,
};

type TreatmentChoice = WeighingCatalogItem & { disposalSite: CodeNameRef | null };

type DraftCell = {
    site: CodeNameRef | null;
    issue: string | null;
};

function missingCellMessage(treatmentName: string, wasteTypeName: string): string {
    return `El tratamiento ${treatmentName} no tiene celda de disposición configurada para el residuo ${wasteTypeName}. Configúrala en Tratamientos.`;
}

function resolveDraftCell(
    draft: WeighingEntryDraft,
    service: WeighingTripService | undefined,
    treatments: TreatmentWithWasteTypes[],
): DraftCell {
    if (!draft.treatmentId) return { site: null, issue: null };
    if (draft.wasteTypeLocked) {
        const discharge = service?.discharges.find((item) => item.wasteTypeId === draft.wasteTypeId);
        const treatment = discharge?.suggestedTreatments.find((item) => item.id === draft.treatmentId);
        if (!treatment) return { site: null, issue: null };
        const site = treatment.disposalSite;
        return {
            site,
            issue: site ? null : missingCellMessage(treatment.name, discharge?.wasteTypeName ?? 'seleccionado'),
        };
    }
    const treatment = treatments.find((item) => item.id === draft.treatmentId);
    if (!treatment) return { site: null, issue: null };
    const link = treatment.wasteTypes.find((item) => item.wasteTypeId === draft.wasteTypeId);
    const site = link?.disposalSite ?? null;
    return {
        site,
        issue: site ? null : missingCellMessage(treatment.name, link?.wasteType.name ?? 'seleccionado'),
    };
}

const quantityFormatter = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });

function serviceTitle(service: WeighingTripService): string {
    return service.serviceNumber ?? service.label ?? 'Servicio sin número';
}

function dischargeSummary(service: WeighingTripService, wasteTypeId: string): string | null {
    const parts = service.discharges
        .filter((discharge) => discharge.wasteTypeId === wasteTypeId)
        .map((discharge) =>
            [quantityFormatter.format(discharge.quantity), discharge.measurementUnitName].filter(Boolean).join(' '),
        );
    return parts.length > 0 ? parts.join(' + ') : null;
}

const DECLARED_KG_REQUIRED_MESSAGE = 'Digita los kg declarados: la cantidad registrada no se puede convertir a kg.';

function declaredKgSuggestion(
    service: WeighingTripService | undefined,
    wasteTypeId: string,
): WeighingDeclaredKgSuggestion | null {
    if (!service || !wasteTypeId) return null;
    return service.declaredKgSuggestions.find((item) => item.wasteTypeId === wasteTypeId) ?? null;
}

function draftDeclaredKg(draft: WeighingEntryDraft, service: WeighingTripService | undefined): number | null {
    return parseWeightInput(draft.declaredKg) ?? declaredKgSuggestion(service, draft.wasteTypeId)?.kg ?? null;
}

function declaredWeightToInput(kg: number | null): string {
    return kg === null ? '' : formatWeightInput(String(kg).replace('.', ','));
}

function DeclaredWeightIcon({ declared }: { declared: WeighingTripDetail['declaredWeight'] }) {
    if (declared.kg === null) return null;
    const unconverted =
        declared.unconvertedCount > 0
            ? ` ${declared.unconvertedCount} ${declared.unconvertedCount === 1 ? 'residuo' : 'residuos'} sin conversión a kg no ${declared.unconvertedCount === 1 ? 'está incluido' : 'están incluidos'}.`
            : '';
    const message = `Peso declarado en ruta: ${formatWeightKg(declared.kg)}. Verifica con la báscula y ajústalo si es necesario.${unconverted}`;
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <button
                    type="button"
                    aria-label={message}
                    className="inline-flex size-5 items-center justify-center rounded-full text-amber-600 outline-none hover:text-amber-700 focus-visible:ring-2 focus-visible:ring-ring dark:text-amber-400 dark:hover:text-amber-300"
                >
                    <CircleAlert className="size-4" />
                </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">{message}</TooltipContent>
        </Tooltip>
    );
}

function distinctNames(values: (string | null | undefined)[]): string[] {
    return [...new Set(values.filter((value): value is string => !!value && !!value.trim()))];
}

export function WeighingEntryForm({
    detail,
    scales,
    onDone,
}: {
    detail: WeighingTripDetail;
    scales: Scale[];
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const { trip, vehicle, services } = detail;
    const [drafts, setDrafts] = useState<WeighingEntryDraft[]>(() => buildWeighingEntryDrafts(services));
    const [clientByService, setClientByService] = useState<Record<string, ClientChoice | null>>({});
    const [scaleId, setScaleId] = useState('');
    const [weightInput, setWeightInput] = useState(() => declaredWeightToInput(detail.declaredWeight.kg));
    const [observations, setObservations] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const [overCapacity, setOverCapacity] = useState<{ message: string; weightInput: string } | null>(null);

    const activeScales = useMemo(() => scales.filter((scale) => scale.active), [scales]);
    const selectedScale = activeScales.find((scale) => scale.id === scaleId) ?? null;
    const weight = parseWeightInput(weightInput);
    const weightError = weightInputError(weight, selectedScale?.maxCapacity ?? null);
    const scaleError = scaleId ? null : 'Selecciona la báscula de entrada.';
    const draftIssue = drafts.map(missingEntryDraftField).find((field) => field !== null) ?? null;
    const { data: treatments } = useQuery({
        queryKey: treatmentsQueryKey,
        queryFn: () => apiClient.get<TreatmentWithWasteTypes[]>('/api/treatments'),
        staleTime: STALE.reference,
        enabled: drafts.some((draft) => !draft.wasteTypeLocked),
    });
    const serviceById = useMemo(() => new Map(services.map((service) => [service.id, service])), [services]);
    const draftCells = useMemo(
        () => drafts.map((draft) => resolveDraftCell(draft, serviceById.get(draft.scheduledServiceId), treatments ?? [])),
        [drafts, serviceById, treatments],
    );
    const cellIssue = draftCells.find((cell) => cell.issue)?.issue ?? null;
    const declaredKgMissing = drafts.some(
        (draft) => draft.wasteTypeId && draftDeclaredKg(draft, serviceById.get(draft.scheduledServiceId)) === null,
    );

    const clientNames = distinctNames(
        services.map((service) => service.clientName ?? clientByService[service.id]?.name ?? null),
    );
    const driverNames = distinctNames(services.map((service) => service.driverName));

    function updateDraft(index: number, patch: Partial<WeighingEntryDraft>) {
        setDrafts((prev) => prev.map((draft, i) => (i === index ? { ...draft, ...patch } : draft)));
    }

    function chooseClient(serviceId: string, client: ClientChoice | null) {
        setClientByService((prev) => ({ ...prev, [serviceId]: client }));
        setDrafts((prev) =>
            prev.map((draft) =>
                draft.scheduledServiceId === serviceId ? { ...draft, generatorId: '' } : draft,
            ),
        );
    }

    const save = useMutation({
        mutationFn: (body: RegisterEntry) =>
            apiClient.post<DisposalTrip>(`/api/weighings/trips/${trip.id}/entry`, body),
        onSuccess: async () => {
            toast.success('Pesaje lleno registrado — el vehículo queda “En planta”.');
            await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
            onDone();
            void presentTicket(trip.id, 'entry');
        },
        onError: async (error) => {
            const apiError = error as ApiError;
            if (apiError.statusCode === 422 && apiError.message.startsWith(DISPOSAL_OVER_CAPACITY_MESSAGE_PREFIX)) {
                setOverCapacity({ message: apiError.message, weightInput });
                return;
            }
            toast.error(apiError.message ?? 'No se pudo registrar el pesaje lleno.');
            if (apiError.statusCode === 409) {
                await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
                onDone();
            }
        },
    });

    const readScale = useMutation({
        mutationFn: () => readScaleWeight(selectedScale?.code ?? ''),
        onSuccess: (reading) => setWeightInput(formatWeightInput(String(reading.weight).replace(/\./g, ','))),
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo leer la báscula.'),
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitted(true);
        if (draftIssue === 'manifestNumber') {
            toast.error(DRAFT_FIELD_MESSAGE.manifestNumber);
            return;
        }
        if (cellIssue) {
            toast.error(cellIssue);
            return;
        }
        if (declaredKgMissing) {
            toast.error(DECLARED_KG_REQUIRED_MESSAGE);
            return;
        }
        if (draftIssue || scaleError || weightError || weight === null) {
            toast.error(REQUIRED_FIELDS_MESSAGE);
            return;
        }
        const parsed = registerEntrySchema.safeParse({
            scaleId,
            weight,
            observations: observations.trim() || null,
            entries: drafts.map((draft) => {
                const service = serviceById.get(draft.scheduledServiceId);
                return {
                    scheduledServiceId: draft.scheduledServiceId,
                    wasteTypeId: draft.wasteTypeId,
                    clientId: service?.clientId ? undefined : (clientByService[draft.scheduledServiceId]?.id ?? null),
                    generatorId: draft.generatorId,
                    treatmentId: draft.treatmentId,
                    manifestNumber: draft.manifestNumber.trim() || null,
                    declaredKg: parseWeightInput(draft.declaredKg),
                };
            }),
        });
        if (!parsed.success) {
            toast.error(parsed.error.issues[0]?.message ?? 'Revisa los datos del pesaje.');
            return;
        }
        save.mutate(parsed.data);
    }

    const missingTare = vehicleNeedsTare(vehicle);
    const usesTare = !vehicle.requiresExitWeighing && !missingTare;
    const tareNetWeight =
        usesTare && !missingTare && weight !== null ? computeTripNetWeight(weight, vehicle.tareWeight as number) : null;
    const belowTare = tareNetWeight !== null && tareNetWeight < 0;
    const cannotSubmit =
        services.length === 0 || cellIssue !== null || belowTare;

    return (
        <WeighingDialogFrame
            title="Registrar pesaje lleno"
            description={
                <>
                    Placa {trip.plate} · viaje {trip.tripNumber} del {formatDateOnly(trip.serviceDate)}. Digita el peso
                    que marca la báscula; la hora de entrada la toma el sistema.
                </>
            }
            onSubmit={handleSubmit}
            footer={
                <>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <OnlineButton type="submit" disabled={save.isPending || !isOnline || cannotSubmit}>
                        {save.isPending ? 'Registrando…' : 'Registrar pesaje lleno'}
                    </OnlineButton>
                </>
            }
        >
                <fieldset className="grid gap-4 sm:grid-cols-2">
                    <legend className="sr-only">Báscula y peso</legend>
                    <ScaleSelectField
                        id="weighing-entry-scale"
                        label="Báscula de entrada"
                        scales={activeScales}
                        value={scaleId}
                        onChange={setScaleId}
                        error={submitted ? scaleError : null}
                        emptyMessage="No hay básculas activas"
                    />
                    <WeightField
                        id="weighing-entry-weight"
                        label="Peso lleno"
                        value={weightInput}
                        onChange={setWeightInput}
                        hint={
                            selectedScale?.maxCapacity != null
                                ? `Capacidad máxima de la báscula: ${formatWeightKg(selectedScale.maxCapacity)}.`
                                : null
                        }
                        error={submitted || (weight !== null && weightError) ? weightError : null}
                        onRead={() => readScale.mutate()}
                        reading={readScale.isPending}
                        readDisabled={!selectedScale}
                        labelAdornment={<DeclaredWeightIcon declared={detail.declaredWeight} />}
                    />
                </fieldset>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-border bg-muted/40 p-3 text-sm sm:grid-cols-3">
                    <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Registro</dt>
                        <dd className="font-mono text-xs font-medium text-foreground">
                            {trip.id.slice(-8).toUpperCase()}
                        </dd>
                    </div>
                    <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Solicitudes atendidas</dt>
                        <dd className="font-medium tabular-nums text-foreground">{services.length}</dd>
                    </div>
                    <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">Clientes</dt>
                        <dd className="break-words font-medium text-foreground">
                            {clientNames.length > 0 ? clientNames.join(', ') : 'Sin cliente asignado'}
                        </dd>
                    </div>
                </dl>

                {missingTare && (
                    <Alert>
                        <AlertTriangle />
                        <AlertDescription>
                            Primera vez de este vehículo en báscula: no tiene tara. Pésalo también a la salida, vacío;
                            ese peso quedará guardado como su tara.
                        </AlertDescription>
                    </Alert>
                )}
                {usesTare && (
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-border bg-muted/40 p-3 text-sm sm:grid-cols-3">
                        <div className="col-span-2 sm:col-span-3">
                            <dt className="text-xs text-muted-foreground">Cálculo del peso neto</dt>
                            <dd className="text-foreground">
                                Este vehículo no requiere pesaje de salida: peso neto = entrada − tara del vehículo.
                            </dd>
                        </div>
                        <div className="min-w-0">
                            <dt className="text-xs text-muted-foreground">Tara del vehículo</dt>
                            <dd className="font-medium tabular-nums text-foreground">
                                {formatWeightKg(vehicle.tareWeight)}
                            </dd>
                        </div>
                        <div className="min-w-0">
                            <dt className="text-xs text-muted-foreground">Peso neto</dt>
                            <dd
                                className={`font-medium tabular-nums ${belowTare ? 'text-destructive' : 'text-foreground'}`}
                            >
                                {tareNetWeight !== null ? formatWeightKg(tareNetWeight) : '—'}
                            </dd>
                        </div>
                        {belowTare && (
                            <p className="col-span-2 text-xs text-destructive sm:col-span-3">
                                {DISPOSAL_ENTRY_BELOW_TARE_MESSAGE}
                            </p>
                        )}
                    </dl>
                )}
                {overCapacity && overCapacity.weightInput === weightInput && save.variables && (
                    <Alert variant="destructive">
                        <AlertTriangle />
                        <AlertTitle>Peso neto fuera de lo esperado</AlertTitle>
                        <AlertDescription className="flex flex-col items-start gap-2">
                            <span>{overCapacity.message}</span>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={save.isPending || !isOnline}
                                onClick={() => save.variables && save.mutate({ ...save.variables, confirmOverCapacity: true })}
                            >
                                Guardar de todos modos
                            </Button>
                        </AlertDescription>
                    </Alert>
                )}
                {services.length === 0 && (
                    <Alert variant="destructive">
                        <AlertTriangle />
                        <AlertDescription>
                            Este viaje ya no tiene servicios pendientes de ingreso. Cierra el formulario y vuelve a
                            buscar la placa.
                        </AlertDescription>
                    </Alert>
                )}

                <VehicleSummary vehicleId={vehicle.id} plate={trip.plate} drivers={driverNames} />

                {services.map((service) => (
                    <fieldset key={service.id} className="flex flex-col gap-3 rounded-lg border border-border p-3">
                        <legend className="px-1 text-sm font-medium text-foreground">{serviceTitle(service)}</legend>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            {service.clientName && <span>Cliente: {service.clientName}</span>}
                            {service.manifestNumber && <span>Manifiesto: {service.manifestNumber}</span>}
                            {service.driverName && <span>Conductor: {service.driverName}</span>}
                            {service.outsideWindow && (
                                <span className="font-medium text-amber-700 dark:text-amber-400">
                                    {DELIVERY_WINDOW_OUTSIDE_LABEL}
                                </span>
                            )}
                        </div>
                        {!service.clientId && (
                            <ClientPicker
                                id={`weighing-client-${service.id}`}
                                value={clientByService[service.id] ?? null}
                                onChange={(client) => chooseClient(service.id, client)}
                            />
                        )}
                        {drafts.map((draft, index) =>
                            draft.scheduledServiceId === service.id ? (
                                <EntryDraftFields
                                    key={`${draft.scheduledServiceId}:${draft.wasteTypeLocked ? draft.wasteTypeId : 'libre'}`}
                                    idPrefix={`weighing-entry-${index}`}
                                    draft={draft}
                                    service={service}
                                    chosenClient={clientByService[service.id] ?? null}
                                    serviceDate={trip.serviceDate.slice(0, 10)}
                                    treatments={treatments ?? []}
                                    cell={draftCells[index]}
                                    submitted={submitted}
                                    onChange={(patch) => updateDraft(index, patch)}
                                />
                            ) : null,
                        )}
                    </fieldset>
                ))}

                <div className="grid gap-2">
                    <Label htmlFor="weighing-entry-observations">Observaciones (opcional)</Label>
                    <Textarea
                        id="weighing-entry-observations"
                        maxLength={1000}
                        value={observations}
                        onChange={(e) => setObservations(e.target.value)}
                    />
                </div>
        </WeighingDialogFrame>
    );
}

function VehicleSummary({
    vehicleId,
    plate,
    drivers,
}: {
    vehicleId: string;
    plate: string;
    drivers: string[];
}) {
    const { data: vehicle } = useVehicle(vehicleId);
    const { data: vehicleTypes } = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType, { includeInactive: true });
    const vehicleTypeName = vehicle?.vehicleTypeId
        ? (vehicleTypes?.find((type) => type.id === vehicle.vehicleTypeId)?.name ?? null)
        : null;

    return (
        <section aria-labelledby="weighing-vehicle-heading" className="flex flex-col gap-2">
            <h3 id="weighing-vehicle-heading" className="text-sm font-medium text-foreground">
                Vehículo y conductor
            </h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                <div>
                    <dt className="text-xs text-muted-foreground">Placa</dt>
                    <dd className="font-mono font-medium text-foreground">{plate}</dd>
                </div>
                <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Tipo de vehículo</dt>
                    <dd className="break-words text-foreground">{vehicleTypeName ?? '—'}</dd>
                </div>
                <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Conductor</dt>
                    <dd className="break-words text-foreground">{drivers.length > 0 ? drivers.join(', ') : '—'}</dd>
                </div>
            </dl>
            <p className="text-xs text-muted-foreground">
                Confirma que coinciden con el vehículo que está en la báscula. Si no coinciden, cancela y busca de nuevo
                la placa.
            </p>
        </section>
    );
}

function ClientPicker({
    id,
    value,
    onChange,
}: {
    id: string;
    value: ClientChoice | null;
    onChange: (client: ClientChoice | null) => void;
}) {
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search.trim(), 300);
    const { data, isFetching } = useQuery({
        queryKey: ['clients-picker', debouncedSearch] as const,
        queryFn: () =>
            apiClient.get<ClientsResponse>(`/api/clients?search=${encodeURIComponent(debouncedSearch)}&limit=20`),
        enabled: debouncedSearch.length > 0,
    });
    const clients = data?.items ?? [];

    if (value) {
        return (
            <div className="grid gap-2">
                <p className="text-sm font-medium text-foreground">Cliente</p>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-1.5 text-sm">
                    <span className="min-w-0 truncate">
                        {value.name}
                        {value.documentNumber && (
                            <span className="ml-2 font-mono text-xs text-muted-foreground">{value.documentNumber}</span>
                        )}
                    </span>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Cambiar cliente ${value.name}`}
                        onClick={() => onChange(null)}
                    >
                        Cambiar
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="grid gap-2">
            <Label htmlFor={id}>Cliente (el servicio no tiene cliente asignado)</Label>
            <SearchInput
                id={id}
                placeholder="Buscar cliente por nombre o documento…"
                autoComplete="off"
                value={search}
                onValueChange={setSearch}
                aria-label="Buscar cliente"
            />
            {debouncedSearch.length > 0 && (
                <div className="max-h-40 overflow-y-auto rounded-lg border border-border" aria-live="polite">
                    {isFetching && clients.length === 0 && (
                        <p className="p-3 text-sm text-muted-foreground">Buscando…</p>
                    )}
                    {!isFetching && clients.length === 0 && (
                        <p className="p-3 text-sm text-muted-foreground">Sin resultados.</p>
                    )}
                    {clients.map((client) => (
                        <button
                            key={client.id}
                            type="button"
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                            onClick={() => {
                                onChange({ id: client.id, name: client.name, documentNumber: client.documentNumber, address: client.address || null });
                                setSearch('');
                            }}
                        >
                            <span className="min-w-0 truncate">{client.name}</span>
                            {client.documentNumber && (
                                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                                    {client.documentNumber}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function EntryDraftFields({
    idPrefix,
    draft,
    service,
    chosenClient,
    serviceDate,
    treatments,
    cell,
    submitted,
    onChange,
}: {
    idPrefix: string;
    draft: WeighingEntryDraft;
    service: WeighingTripService;
    chosenClient: ClientChoice | null;
    serviceDate: string;
    treatments: TreatmentWithWasteTypes[];
    cell: DraftCell;
    submitted: boolean;
    onChange: (patch: Partial<WeighingEntryDraft>) => void;
}) {
    const discharge = service.discharges.find((item) => item.wasteTypeId === draft.wasteTypeId);
    const quantity = draft.wasteTypeLocked ? dischargeSummary(service, draft.wasteTypeId) : null;
    const chosenClientId = service.clientId ? null : (chosenClient?.id ?? null);
    const chosenClientWasteTypes = useQuery({
        queryKey: [...weighingKeys.all(), 'client-waste-types', chosenClientId, serviceDate],
        queryFn: () =>
            apiClient.get<WeighingWasteTypeOption[]>(
                `/api/weighings/client-waste-types?clientId=${encodeURIComponent(chosenClientId ?? '')}&serviceDate=${serviceDate}`,
            ),
        enabled: !!chosenClientId,
        staleTime: STALE.operational,
    });
    const allowedWasteTypes = service.clientId
        ? service.allowedWasteTypes
        : chosenClientId
          ? (chosenClientWasteTypes.data ?? null)
          : null;
    const clientName = service.clientName ?? chosenClient?.name ?? 'seleccionado';
    const eligibilityIssue = !allowedWasteTypes
        ? null
        : allowedWasteTypes.length === 0
          ? CLIENT_WITHOUT_WASTE_TYPES_MESSAGE
          : draft.wasteTypeLocked && !allowedWasteTypes.some((option) => option.id === draft.wasteTypeId)
            ? wasteTypeNotAllowedMessage(discharge?.wasteTypeName ?? 'declarado', clientName)
            : null;
    const generatorError = submitted && !draft.generatorId ? DRAFT_FIELD_MESSAGE.generatorId : null;
    const generatorClientId = service.clientId ?? chosenClient?.id ?? null;
    const generatorsPath = generatorClientId
        ? `/api/weighings/clients/${encodeURIComponent(generatorClientId)}/generators`
        : null;
    const onGeneratorChange = (generatorId: string) => onChange({ generatorId });
    const originAddress = service.clientId ? service.clientAddress : (chosenClient?.address ?? null);
    const manifestError =
        submitted && draft.hazardous && !draft.manifestNumber.trim() ? DRAFT_FIELD_MESSAGE.manifestNumber : null;
    const kgSuggestion = declaredKgSuggestion(service, draft.wasteTypeId);
    const kgError =
        submitted && draft.wasteTypeId && draftDeclaredKg(draft, service) === null
            ? DECLARED_KG_REQUIRED_MESSAGE
            : null;
    const kgHint = kgSuggestion
        ? `Sugerido por ${DECLARED_KG_SOURCE_LABEL[kgSuggestion.source].toLowerCase()}: ${formatWeightKg(kgSuggestion.kg)}. Déjalo vacío para usarlo o corrígelo; se usa para repartir el peso neto.`
        : draft.wasteTypeId
          ? 'La cantidad registrada no se puede convertir a kg: digita los kg de este residuo.'
          : null;

    return (
        <div className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3">
            {draft.wasteTypeLocked ? (
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">
                        {discharge?.wasteTypeName ?? 'Residuo sin nombre'}
                    </p>
                    {quantity && <Badge className="text-sm py-2.5! tabular-nums">Declarado: {quantity}</Badge>}
                </div>
            ) : (
                <p className="text-xs text-muted-foreground">
                    El conductor no declaró residuos en este servicio. Selecciona el residuo que ingresa.
                </p>
            )}
            {eligibilityIssue && (
                <p role="alert" className="text-xs text-destructive">
                    {eligibilityIssue}
                </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2 sm:col-span-2">
                    <Label htmlFor={`${idPrefix}-generator`}>Generador</Label>
                    <GeneratorSelect
                        id={`${idPrefix}-generator`}
                        basePath={generatorsPath}
                        value={draft.generatorId}
                        onChange={onGeneratorChange}
                        preferredIds={service.requestGeneratorIds}
                        invalid={!!generatorError}
                        describedBy={generatorError ? `${idPrefix}-generator-error` : undefined}
                    />
                    <FieldError id={`${idPrefix}-generator-error`} message={generatorError} />
                </div>
                <div className="grid gap-2 sm:col-span-2">
                    <Label htmlFor={`${idPrefix}-manifest`}>
                        N.º de manifiesto{draft.hazardous ? '' : ' (opcional)'}
                    </Label>
                    <Input
                        id={`${idPrefix}-manifest`}
                        maxLength={100}
                        value={draft.manifestNumber}
                        onChange={(e) => onChange({ manifestNumber: e.target.value })}
                        aria-invalid={!!manifestError}
                        aria-required={draft.hazardous}
                        aria-describedby={manifestError ? `${idPrefix}-manifest-error` : undefined}
                    />
                    {draft.hazardous && !manifestError && (
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                            <AlertTriangle className="size-3" aria-hidden="true" />
                            {HAZARDOUS_MANIFEST_MESSAGE}.
                        </p>
                    )}
                    <FieldError id={`${idPrefix}-manifest-error`} message={manifestError} />
                </div>
                <div className="sm:col-span-2">
                    <WeightField
                        id={`${idPrefix}-declared-kg`}
                        label={kgSuggestion ? 'Kg declarados (opcional)' : 'Kg declarados'}
                        value={draft.declaredKg}
                        onChange={(declaredKg) => onChange({ declaredKg })}
                        hint={kgHint}
                        error={kgError}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor={`${idPrefix}-origin`}>Origen</Label>
                    <Input
                        id={`${idPrefix}-origin`}
                        readOnly
                        disabled
                        value={originAddress ?? (service.clientId || chosenClient ? 'Cliente sin dirección registrada' : 'Selecciona primero el cliente')}
                    />
                    <p className="text-xs text-muted-foreground">Dirección registrada en la ficha del cliente.</p>
                </div>
                {draft.wasteTypeLocked ? (
                    <CatalogSelectField
                        id={`${idPrefix}-treatment`}
                        label="Tratamiento"
                        placeholder="Selecciona el tratamiento"
                        items={suggestedTreatments(discharge?.suggestedTreatments)}
                        value={draft.treatmentId}
                        onChange={(treatmentId) => onChange({ treatmentId })}
                        error={submitted && !draft.treatmentId ? DRAFT_FIELD_MESSAGE.treatmentId : null}
                        emptyMessage="El residuo no tiene tratamientos asociados"
                        footer={draft.treatmentId ? <DisposalSiteNote cell={cell} /> : null}
                    />
                ) : (
                    <FreeWasteTypeFields
                        idPrefix={idPrefix}
                        draft={draft}
                        allowedWasteTypes={allowedWasteTypes}
                        treatments={treatments}
                        cell={cell}
                        submitted={submitted}
                        onChange={onChange}
                    />
                )}
            </div>
        </div>
    );
}

function suggestedTreatments(items: WeighingSuggestedTreatment[] | undefined): TreatmentChoice[] {
    return (items ?? []).map((item) => ({ id: item.id, name: item.name, disposalSite: item.disposalSite }));
}

function DisposalSiteNote({ cell }: { cell: DraftCell }) {
    if (cell.site) {
        return (
            <p className="text-xs text-muted-foreground">
                Celda de disposición:{' '}
                <span className="font-medium text-foreground">
                    <span className="font-mono">{cell.site.code}</span> · {cell.site.name}
                </span>
            </p>
        );
    }
    if (!cell.issue) return null;
    return (
        <p role="alert" className="flex items-start gap-1 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
            <span>
                <span className="font-medium">Sin celda parametrizada.</span> {cell.issue}
            </span>
        </p>
    );
}

function FreeWasteTypeFields({
    idPrefix,
    draft,
    allowedWasteTypes,
    treatments,
    cell,
    submitted,
    onChange,
}: {
    idPrefix: string;
    draft: WeighingEntryDraft;
    allowedWasteTypes: WeighingWasteTypeOption[] | null;
    treatments: TreatmentWithWasteTypes[];
    cell: DraftCell;
    submitted: boolean;
    onChange: (patch: Partial<WeighingEntryDraft>) => void;
}) {
    const { wasteEnabled } = useBusinessTerms();
    const allowedTreatments = useMemo<TreatmentChoice[]>(
        () =>
            allowedWasteTypes
                ? (allowedWasteTypes.find((option) => option.id === draft.wasteTypeId)?.treatments ?? [])
                : draft.wasteTypeId
                ? treatments
                      .filter((treatment) => treatment.active)
                      .flatMap((treatment) => {
                          const link = treatment.wasteTypes.find((item) => item.wasteTypeId === draft.wasteTypeId);
                          return link ? [{ id: treatment.id, name: treatment.name, disposalSite: link.disposalSite }] : [];
                      })
                : [],
        [allowedWasteTypes, treatments, draft.wasteTypeId],
    );

    return (
        <>
            <div className="grid gap-2">
                <Label htmlFor={`${idPrefix}-waste-type`}>Residuo</Label>
                {allowedWasteTypes ? (
                    <WasteTypeCombobox
                        options={allowedWasteTypes}
                        wasteEnabled={wasteEnabled}
                        value={draft.wasteTypeId}
                        onChange={(wasteTypeId) =>
                            onChange({
                                wasteTypeId,
                                treatmentId: '',
                                hazardous:
                                    allowedWasteTypes.find((option) => option.id === wasteTypeId)?.hazardous ?? false,
                            })
                        }
                        invalid={submitted && !draft.wasteTypeId}
                    />
                ) : (
                    <WasteTypeSelect
                        id={`${idPrefix}-waste-type`}
                        value={draft.wasteTypeId}
                        onChange={(wasteTypeId, wasteType) =>
                            onChange({
                                wasteTypeId,
                                treatmentId: '',
                                hazardous: wasteType ? isHazardousWasteType(wasteType) : false,
                            })
                        }
                        placeholder="Selecciona el residuo"
                        searchPlaceholder="Buscar residuo…"
                        invalid={submitted && !draft.wasteTypeId}
                    />
                )}
                <FieldError
                    id={`${idPrefix}-waste-type-error`}
                    message={submitted && !draft.wasteTypeId ? DRAFT_FIELD_MESSAGE.wasteTypeId : null}
                />
            </div>
            <CatalogSelectField
                id={`${idPrefix}-treatment`}
                label="Tratamiento"
                placeholder={draft.wasteTypeId ? 'Selecciona el tratamiento' : 'Primero selecciona el residuo'}
                items={allowedTreatments}
                value={draft.treatmentId}
                onChange={(treatmentId) => onChange({ treatmentId })}
                error={submitted && !draft.treatmentId ? DRAFT_FIELD_MESSAGE.treatmentId : null}
                emptyMessage={
                    draft.wasteTypeId ? 'El residuo no tiene tratamientos asociados' : 'Primero selecciona el residuo'
                }
                footer={draft.treatmentId ? <DisposalSiteNote cell={cell} /> : null}
            />
        </>
    );
}

function CatalogSelectField({
    id,
    label,
    placeholder,
    items,
    value,
    onChange,
    error,
    emptyMessage,
    footer,
}: {
    id: string;
    label: string;
    placeholder: string;
    items: WeighingCatalogItem[];
    value: string;
    onChange: (value: string) => void;
    error: string | null;
    emptyMessage: string;
    footer?: ReactNode;
}) {
    const errorId = `${id}-error`;
    return (
        <div className="grid gap-2">
            <Label htmlFor={id}>{label}</Label>
            <Select value={value || undefined} onValueChange={onChange} disabled={items.length === 0}>
                <SelectTrigger
                    id={id}
                    className={cn("w-full", items.length === 0 && "border-destructive text-destructive")}
                    aria-invalid={!!error}
                    aria-describedby={error ? errorId : undefined}
                >
                    <SelectValue placeholder={items.length === 0 ? emptyMessage : placeholder} />
                </SelectTrigger>
                <SelectContent>
                    {items.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                            {item.name}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <FieldError id={errorId} message={error} />
            {footer}
        </div>
    );
}
