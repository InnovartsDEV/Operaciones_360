import { statusBadgeClass } from '@/lib/tone-colors';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    Client,
    ClientCreditStudyStatus,
    CreditStudyDecision,
    GenerateQuote,
    QuotePreviewDocument,
    WasteRequest,
} from '@repo/shared';
import { DEFAULT_QUOTE_VAT_RATE, formatVatRate, quoteVatValue, usesUnifiedContract } from '@repo/shared';
import { authClient } from '../../../../lib/auth-client';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Input } from '../../../../components/ui/input';
import { AlertCircle, CheckCircle2, ChevronRight, DollarSign, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { Button } from '../../../../components/ui/button';
import { Label } from '../../../../components/ui/label';
import { CurrencyInput } from '../../../../components/CurrencyInput';
import { Textarea } from '../../../../components/ui/textarea';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { usePermissions } from '../../../../lib/permissions';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { tariffCurrency } from '../../../../lib/tariffs';
import { useWasteRequestCatalogs } from '../../../../lib/waste-request-catalogs';
import { previewTemplatePdfs } from '../lib/plantillas-client';
import { WasteRequestQuoteReview, type QuotePreviewFile } from './WasteRequestQuoteReview';
import { Badge } from '../../../../components/ui/badge';
import { QuoteContractFields } from './QuoteContractFields';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { formatAxleConfigurationLabel } from '../../../../lib/axle-configurations';
import {
    resolveContractValues,
    toQuoteContract,
    type ContractEdits,
} from '../lib/quote-contract';
import { OnlineButton } from '@/components/OnlineButton';

const round = (value: number) => Math.round(value * 100) / 100;

function billableQuantity(item: WasteRequest['items'][number]): number {
    if (item.lineValue != null && item.tariffValue != null && item.tariffValue > 0) {
        return item.lineValue / item.tariffValue;
    }
    return item.approximateQuantity;
}

export function WasteRequestQuoteForm({
    wasteRequest,
    onDone,
    onReviewChange,
}: {
    wasteRequest: WasteRequest;
    onDone: () => void;
    onReviewChange?: (reviewing: boolean) => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const { can, hasModule } = usePermissions();
    const terms = useBusinessTerms();
    const weighingEnabled = hasModule('WEIGHING');
    const [tripsInput, setTripsInput] = useState('');
    const canNegotiate = can('wasteRequest', 'negotiateTariff');
    const canCreateTariff = can('tariff', 'create');
    const createTariffSearch = (item: WasteRequest['items'][number]) => ({
        crear: 'residuo' as const,
        wasteTypeId: item.wasteTypeId,
        ...(item.treatmentId ? { tratamientoId: item.treatmentId } : {}),
        measurementUnitId: item.measurementUnitId,
        volverSolicitud: wasteRequest.id,
    });
    const { data: catalogs } = useWasteRequestCatalogs();
    const pricedItems = wasteRequest.items.filter(
        (item) => item.tarifaResiduoId && item.tariffValue != null,
    );
    const isPriced = (item: WasteRequest['items'][number]) =>
        !!item.tarifaResiduoId && item.tariffValue != null;
    const unpricedItems = wasteRequest.items.filter((item) => !isPriced(item));
    const hasUnpricedItems = unpricedItems.length > 0;
    const hasVehicleTariff =
        !!wasteRequest.tarifaVehiculoId && wasteRequest.vehicleTariffValue != null;
    const [itemValues, setItemValues] = useState<Record<string, number | null>>(() =>
        Object.fromEntries(pricedItems.map((item) => [item.id, item.tariffValue])),
    );
    const [vehicleValue, setVehicleValue] = useState<number | null>(
        wasteRequest.vehicleTariffValue,
    );
    const [manualTotal, setManualTotal] = useState<number | null>(null);
    const [observations, setObservations] = useState('');
    const [applyVat, setApplyVat] = useState(false);
    const [vatRateInput, setVatRateInput] = useState(String(DEFAULT_QUOTE_VAT_RATE));
    const { data: client } = useQuery({
        queryKey: ['client', wasteRequest.clientId],
        queryFn: () => apiClient.get<Client>(`/api/clients/${wasteRequest.clientId}`),
    });
    const [contractEdits, setContractEdits] = useState<ContractEdits>({});
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const unifiedContract = usesUnifiedContract(activeOrganization?.slug);
    const contractValues = resolveContractValues(
        wasteRequest,
        client,
        contractEdits,
        unifiedContract,
    );
    const contract = toQuoteContract(contractValues, unifiedContract);

    const unitName = (id: string) =>
        catalogs?.measurementUnit.find((unit) => unit.id === id)?.name ?? '';

    const lineFor = (item: WasteRequest['items'][number]): number | null => {
        const unitValue = itemValues[item.id] ?? item.tariffValue;
        if (unitValue == null) return item.lineValue;
        return round(billableQuantity(item) * unitValue);
    };

    const transportValue =
        hasVehicleTariff && vehicleValue != null && wasteRequest.tripsCount != null
            ? round(wasteRequest.tripsCount * vehicleValue)
            : wasteRequest.transportValue;

    const lines = wasteRequest.items
        .map((item) => lineFor(item))
        .filter((line): line is number => line != null);
    const suggestedTotal =
        lines.length === 0 && transportValue == null
            ? null
            : round(lines.reduce((sum, line) => sum + line, 0) + (transportValue ?? 0));

    const value = manualTotal ?? suggestedTotal;
    const parsedVatRate = Number(vatRateInput.replace(',', '.'));
    const vatRate =
        vatRateInput.trim() !== '' &&
        Number.isFinite(parsedVatRate) &&
        parsedVatRate > 0 &&
        parsedVatRate <= 100
            ? Math.round(parsedVatRate * 100) / 100
            : null;
    const invalidVatRate = applyVat && vatRate === null;
    const vatValue =
        applyVat && vatRate !== null && value != null && value > 0
            ? quoteVatValue(value, vatRate)
            : null;
    const adjustment =
        value != null && suggestedTotal != null && round(value - suggestedTotal) !== 0
            ? round(value - suggestedTotal)
            : null;
    const invalidUnitValue =
        pricedItems.some((item) => !(itemValues[item.id] != null && itemValues[item.id]! > 0)) ||
        (hasVehicleTariff && !(vehicleValue != null && vehicleValue > 0));
    const needsObservation = adjustment !== null && !observations.trim();
    const [studyStatus, setStudyStatus] = useState<ClientCreditStudyStatus | ''>('');
    const [creditLimit, setCreditLimit] = useState<number | null>(null);
    const [rejectionReason, setRejectionReason] = useState('');

    const isCredit = wasteRequest.paymentTerms === 'CREDITO';
    const creditStudyEnabled = false;
    const canRecordStudy = creditStudyEnabled && isCredit && can('client', 'creditStudy');
    const studyIncomplete =
        !!studyStatus &&
        ((studyStatus === 'APROBADO' && !(creditLimit != null && creditLimit > 0)) ||
            (studyStatus === 'RECHAZADO' && !rejectionReason.trim()));

    const missingTransportTariff = wasteRequest.requiresTransport && !hasVehicleTariff;
    const canCreateVehicleTariff = canCreateTariff && !!wasteRequest.vehicleTypeId;
    const missingTrips = wasteRequest.requiresTransport && wasteRequest.tripsCount == null;
    const axleOptions = (catalogs?.axleConfiguration ?? []).filter(
        (config) => config.vehicleTypeId === wasteRequest.vehicleTypeId,
    );
    const trips = Number(tripsInput);
    const validTrips = Number.isInteger(trips) && trips > 0;
    const setTrips = useMutation({
        mutationFn: () =>
            apiClient.patch<WasteRequest>(`/api/orders/${wasteRequest.id}/trips`, { trips }),
        onSuccess: async (result) => {
            queryClient.setQueryData(['waste-request', wasteRequest.id], result);
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo guardar la cantidad de viajes.'),
    });
    const setAxleConfiguration = useMutation({
        mutationFn: (axleConfigurationId: string) =>
            apiClient.patch<WasteRequest>(
                `/api/orders/${wasteRequest.id}/axle-configuration`,
                { axleConfigurationId },
            ),
        onSuccess: async (result) => {
            queryClient.setQueryData(['waste-request', wasteRequest.id], result);
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
        },
        onError: (error) =>
            toast.error(
                (error as ApiError).message ?? 'No se pudo guardar la configuración de ejes.',
            ),
    });
    const vehicleTypeName = wasteRequest.vehicleTypeId
        ? (catalogs?.vehicleType.find((type) => type.id === wasteRequest.vehicleTypeId)?.name ?? null)
        : null;

    const isValueValid =
        !hasUnpricedItems &&
        !missingTransportTariff &&
        !missingTrips &&
        value != null &&
        Number.isFinite(value) &&
        value > 0 &&
        !invalidUnitValue &&
        !!contract;

    const buildBody = (): GenerateQuote => ({
        value: value as number,
        ...(applyVat && vatRate !== null ? { vatRate } : {}),
        contract: contract as NonNullable<typeof contract>,
        ...(observations.trim() ? { observations: observations.trim() } : {}),
        ...(canNegotiate && pricedItems.length > 0
            ? {
                  items: pricedItems.map((item) => ({
                      itemId: item.id,
                      tariffValue: itemValues[item.id] as number,
                  })),
              }
            : {}),
        ...(canNegotiate && hasVehicleTariff && vehicleValue != null
            ? { vehicleTariffValue: vehicleValue }
            : {}),
    });

    const [preview, setPreview] = useState<{ body: GenerateQuote; files: QuotePreviewFile[] } | null>(
        null,
    );

    useEffect(() => {
        if (!preview) return;
        return () => preview.files.forEach((file) => URL.revokeObjectURL(file.url));
    }, [preview]);

    const prepare = useMutation({
        mutationFn: async () => {
            const body = buildBody();
            const documents = await apiClient.post<QuotePreviewDocument[]>(
                `/api/orders/${wasteRequest.id}/quote/preview`,
                body,
            );
            const blobs = await previewTemplatePdfs(documents);
            return {
                body,
                files: documents.map((document, index) => ({
                    templateCode: document.templateCode,
                    label: document.label,
                    url: URL.createObjectURL(blobs[index]!),
                })),
            };
        },
        onSuccess: (result) => {
            send.reset();
            setPreview(result);
            onReviewChange?.(true);
        },
    });

    const send = useMutation({
        mutationFn: async (body: GenerateQuote) => {
            if (canRecordStudy && studyStatus) {
                const decision: CreditStudyDecision =
                    studyStatus === 'APROBADO'
                        ? { status: 'APROBADO', creditLimit: creditLimit as number }
                        : { status: 'RECHAZADO', reason: rejectionReason.trim() };
                await apiClient.patch(
                    `/api/clients/${wasteRequest.clientId}/credit-study`,
                    decision,
                );
            }
            return apiClient.patch<WasteRequest>(
                `/api/orders/${wasteRequest.id}/quote`,
                body,
            );
        },
        onSuccess: async () => {
            toast.success('Cotización enviada al cliente.');
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({
                queryKey: ['waste-request', wasteRequest.id],
            });
            await queryClient.invalidateQueries({ queryKey: ['client', wasteRequest.clientId] });
            await queryClient.invalidateQueries({
                queryKey: ['waste-request-documents', wasteRequest.id],
            });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!isValueValid || studyIncomplete || needsObservation || invalidVatRate) return;
        prepare.mutate();
    }

    if (preview) {
        return (
            <WasteRequestQuoteReview
                wasteRequest={wasteRequest}
                files={preview.files}
                sending={send.isPending}
                sendError={
                    send.error
                        ? ((send.error as ApiError).message ?? 'No se pudo enviar la cotización.')
                        : null
                }
                disabled={!isOnline}
                onBack={() => {
                    send.reset();
                    prepare.reset();
                    setPreview(null);
                    onReviewChange?.(false);
                }}
                onSend={() => send.mutate(preview.body)}
            />
        );
    }

    return (
        <>
            <DialogHeader className="shrink-0 gap-1 border-b px-4 pt-4 pr-12 pb-3">
                <DialogTitle className="flex items-center gap-2">
                    <DollarSign className='h-4 w-4'/>Generar cotización</DialogTitle>
                <DialogDescription className='text-sm text-muted-foreground'>
                    Folio {wasteRequest.folio} — registra el valor cotizado y los datos del
                    contrato. Antes de enviarlos al cliente revisas la cotización y el contrato
                    en PDF.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
                    <fieldset disabled={prepare.isPending} className="contents">
                    {hasUnpricedItems && (
                        <Alert>
                            <AlertCircle />
                            <AlertDescription>
                                <span>
                                    {unpricedItems.length === 1
                                        ? `Este ${terms.item} no tiene tarifa: `
                                        : `Estos ${terms.items} no tienen tarifa: `}
                                    <span className="font-medium text-foreground">
                                        {unpricedItems
                                            .map((item) => item.wasteType?.name ?? terms.itemTitle)
                                            .join(', ')}
                                    </span>
                                    . Para cotizar, todos los {terms.items} deben tener su tarifa creada
                                    {canCreateTariff
                                        ? `. Haz clic en el ${terms.item} para crear su tarifa.`
                                        : '. Pide a un usuario con permiso que la cree.'}
                                </span>
                            </AlertDescription>
                        </Alert>
                    )}
                    {missingTrips && !weighingEnabled && (
                        <Alert>
                            <AlertCircle />
                            <AlertDescription className="flex flex-col gap-3">
                                <span>Ingresa la cantidad de viajes para calcular el valor del transporte.</span>
                                <div className="flex gap-2">
                                    <Input
                                        type="number"
                                        min={1}
                                        step={1}
                                        aria-label="Cantidad de viajes"
                                        className="bg-background"
                                        value={tripsInput}
                                        onChange={(event) => setTripsInput(event.target.value)}
                                    />
                                    <Button
                                        type="button"
                                        disabled={!validTrips || setTrips.isPending || !isOnline}
                                        onClick={() => setTrips.mutate()}
                                    >
                                        {setTrips.isPending ? 'Guardando…' : 'Guardar'}
                                    </Button>
                                </div>
                            </AlertDescription>
                        </Alert>
                    )}
                    {missingTrips && weighingEnabled && (
                        <Alert>
                            <AlertCircle />
                            <AlertDescription className="flex flex-col gap-3">
                                <span>
                                    El cliente solo eligió el tipo de vehículo
                                    {vehicleTypeName ? ` (${vehicleTypeName})` : ''}.{' '}
                                    <span className="font-medium text-foreground">
                                        Elige la configuración de ejes
                                    </span>{' '}
                                    para calcular los viajes y el valor del transporte.
                                </span>
                                {axleOptions.length === 0 ? (
                                    <span>
                                        {vehicleTypeName ?? 'Este tipo de vehículo'} no tiene
                                        configuraciones de ejes activas. Créala en Configuración de
                                        ejes.
                                    </span>
                                ) : (
                                    <Select
                                        value={wasteRequest.axleConfigurationId ?? undefined}
                                        onValueChange={(value) => setAxleConfiguration.mutate(value)}
                                        disabled={setAxleConfiguration.isPending || !isOnline}
                                    >
                                        <SelectTrigger
                                            aria-label="Configuración de ejes"
                                            className="w-full bg-background"
                                        >
                                            <SelectValue
                                                placeholder={
                                                    setAxleConfiguration.isPending
                                                        ? 'Guardando…'
                                                        : 'Selecciona la configuración de ejes'
                                                }
                                            />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {axleOptions.map((config) => (
                                                <SelectItem key={config.id} value={config.id}>
                                                    {formatAxleConfigurationLabel(config)}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {missingTransportTariff && (
                        <Alert>
                            <AlertCircle />
                            <AlertDescription>
                                <span>
                                    La solicitud requiere transporte y{' '}
                                    <span className="font-medium text-foreground">
                                        no tiene tarifa de transporte
                                        {vehicleTypeName ? ` para ${vehicleTypeName}` : ''}
                                    </span>
                                    {canCreateVehicleTariff
                                        ? '. Haz clic en Transporte para crear su tarifa.'
                                        : '. Edita la solicitud y elige la tarifa de transporte antes de cotizar.'}
                                </span>
                            </AlertDescription>
                        </Alert>
                    )}
                    {(wasteRequest.items.length > 0 || hasVehicleTariff || missingTransportTariff) && (
                        <div className="flex flex-col gap-2">
                            <div className="flex items-baseline justify-between gap-2">
                                <Label>Tarifas de la cotización</Label>
                                {!canNegotiate && (
                                    <span className="text-xs text-muted-foreground">
                                        Sin permiso para negociar tarifas
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-col divide-y divide-border rounded-md border border-border">
                                {wasteRequest.items.map((item) => {
                                    if (!isPriced(item)) {
                                        const content = (
                                            <>
                                                <div className="flex min-w-0 flex-col gap-0.5">
                                                    <span className="flex items-center gap-2 font-medium text-foreground">
                                                        <span className="truncate">
                                                            {item.wasteType?.name ?? terms.itemTitle}
                                                        </span>
                                                        <Badge variant="outline">Sin tarifa</Badge>
                                                    </span>
                                                    <span className="text-xs text-muted-foreground">
                                                        {item.treatment?.name ? `${item.treatment.name} · ` : ''}
                                                        {item.approximateQuantity} {unitName(item.measurementUnitId)}
                                                    </span>
                                                </div>
                                                <span className="text-xs text-muted-foreground sm:text-right">
                                                    {canCreateTariff ? (
                                                        <span className="inline-flex items-center gap-1 font-medium text-primary">
                                                            Crear tarifa
                                                            <ChevronRight className="size-3.5" />
                                                        </span>
                                                    ) : (
                                                        'Sin valor unitario'
                                                    )}
                                                </span>
                                                <span className="text-right text-muted-foreground tabular-nums">
                                                    —
                                                </span>
                                            </>
                                        );
                                        const rowClass =
                                            'grid gap-2 p-3 text-sm sm:grid-cols-[1fr_9rem_8rem] sm:items-center';
                                        return canCreateTariff ? (
                                            <Link
                                                key={item.id}
                                                to="/tariffs"
                                                search={createTariffSearch(item)}
                                                className={`${rowClass} transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none`}
                                                aria-label={`Crear tarifa para ${item.wasteType?.name ?? terms.item}`}
                                            >
                                                {content}
                                            </Link>
                                        ) : (
                                            <div key={item.id} className={rowClass}>
                                                {content}
                                            </div>
                                        );
                                    }
                                    const current = itemValues[item.id];
                                    const negotiated =
                                        item.listTariffValue != null &&
                                        current != null &&
                                        current !== item.listTariffValue;
                                    const line = lineFor(item);
                                    return (
                                        <div
                                            key={item.id}
                                            className="grid gap-2 p-3 text-sm sm:grid-cols-[1fr_9rem_8rem] sm:items-center"
                                        >
                                            <div className="flex min-w-0 flex-col gap-0.5">
                                                <span className="flex items-center gap-2 font-medium text-foreground">
                                                    <span className="truncate">
                                                        {item.wasteType?.name ?? terms.itemTitle}
                                                    </span>
                                                    {negotiated && <Badge variant="secondary">Negociado</Badge>}
                                                </span>
                                                <span className="text-xs text-muted-foreground">
                                                    {item.treatment?.name ? `${item.treatment.name} · ` : ''}
                                                    {item.approximateQuantity} {unitName(item.measurementUnitId)}
                                                    {item.listTariffValue != null &&
                                                        ` · Lista ${tariffCurrency.format(item.listTariffValue)}`}
                                                </span>
                                            </div>
                                            <CurrencyInput
                                                aria-label={`Valor unitario de ${item.wasteType?.name ?? terms.item}`}
                                                value={current ?? null}
                                                onValueChange={(next) =>
                                                    setItemValues((prev) => ({ ...prev, [item.id]: next }))
                                                }
                                                disabled={!canNegotiate}
                                            />
                                            <span className="text-right font-medium text-foreground tabular-nums">
                                                {line != null ? tariffCurrency.format(line) : '—'}
                                            </span>
                                        </div>
                                    );
                                })}
                                {hasVehicleTariff && (
                                    <div className="grid gap-2 p-3 text-sm sm:grid-cols-[1fr_9rem_8rem] sm:items-center">
                                        <div className="flex min-w-0 flex-col gap-0.5">
                                            <span className="flex items-center gap-2 font-medium text-foreground">
                                                Transporte
                                                {wasteRequest.listVehicleTariffValue != null &&
                                                    vehicleValue != null &&
                                                    vehicleValue !== wasteRequest.listVehicleTariffValue && (
                                                        <Badge variant="secondary">Negociado</Badge>
                                                    )}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {vehicleTypeName ? `${vehicleTypeName} · ` : ''}
                                                {wasteRequest.tripsCount ?? '—'} viaje(s)
                                                {wasteRequest.listVehicleTariffValue != null &&
                                                    ` · Lista ${tariffCurrency.format(wasteRequest.listVehicleTariffValue)} por viaje`}
                                            </span>
                                        </div>
                                        <CurrencyInput
                                            aria-label="Valor por viaje"
                                            value={vehicleValue}
                                            onValueChange={setVehicleValue}
                                            disabled={!canNegotiate}
                                        />
                                        <span className="text-right font-medium text-foreground tabular-nums">
                                            {transportValue != null ? tariffCurrency.format(transportValue) : '—'}
                                        </span>
                                    </div>
                                )}
                                {missingTransportTariff &&
                                    (canCreateVehicleTariff ? (
                                        <Link
                                            to="/tariffs"
                                            search={{
                                                crear: 'vehiculo',
                                                vehicleTypeId: wasteRequest.vehicleTypeId ?? undefined,
                                                volverSolicitud: wasteRequest.id,
                                            }}
                                            className="flex items-center justify-between gap-2 p-3 text-sm transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                                            aria-label="Crear tarifa de transporte"
                                        >
                                            <span className="flex min-w-0 flex-col gap-0.5">
                                                <span className="flex items-center gap-2 font-medium text-foreground">
                                                    Transporte
                                                    <Badge variant="outline">Sin tarifa</Badge>
                                                </span>
                                                {vehicleTypeName && (
                                                    <span className="text-xs text-muted-foreground">
                                                        {vehicleTypeName} · {wasteRequest.tripsCount ?? '—'} viaje(s)
                                                    </span>
                                                )}
                                            </span>
                                            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                                                {vehicleTypeName ? `Crear tarifa para ${vehicleTypeName}` : 'Crear tarifa'}
                                                <ChevronRight className="size-3.5" />
                                            </span>
                                        </Link>
                                    ) : (
                                        <div className="flex items-center justify-between gap-2 p-3 text-sm">
                                            <span className="flex min-w-0 flex-col gap-0.5">
                                                <span className="font-medium text-foreground">Transporte</span>
                                                {vehicleTypeName && (
                                                    <span className="text-xs text-muted-foreground">
                                                        {vehicleTypeName}
                                                    </span>
                                                )}
                                            </span>
                                            <Badge variant="outline">Sin tarifa de transporte</Badge>
                                        </div>
                                    ))}
                                {suggestedTotal != null && (
                                    <div className="flex items-baseline justify-between gap-4 p-3 text-sm">
                                        <span className="font-medium text-foreground">Total sugerido</span>
                                        <span className="font-semibold text-foreground tabular-nums">
                                            {tariffCurrency.format(suggestedTotal)}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                    <div className="grid gap-2">
                        <div className="flex items-baseline justify-between gap-2">
                            <Label htmlFor="wr-quote-value">Total cotizado</Label>
                            {!hasUnpricedItems && manualTotal != null && suggestedTotal != null && (
                                <Button
                                    type="button"
                                    variant="link"
                                    size="sm"
                                    className="h-auto p-0"
                                    onClick={() => setManualTotal(null)}
                                >
                                    Usar total sugerido
                                </Button>
                            )}
                        </div>
                        <CurrencyInput
                            id="wr-quote-value"
                            value={value}
                            onValueChange={setManualTotal}
                            disabled={hasUnpricedItems}
                            required
                        />
                        {adjustment !== null && (
                            <p className="text-xs text-muted-foreground">
                                Ajuste comercial de{' '}
                                <span className="font-medium text-foreground">
                                    {tariffCurrency.format(adjustment)}
                                </span>{' '}
                                sobre el total sugerido. Indica el motivo en las observaciones.
                            </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="wr-quote-apply-vat"
                                    checked={applyVat}
                                    onCheckedChange={(checked) => setApplyVat(checked === true)}
                                />
                                <Label htmlFor="wr-quote-apply-vat" className="font-normal">
                                    Aplicar IVA
                                </Label>
                            </div>
                            {applyVat && (
                                <div className="flex items-center gap-1.5">
                                    <Input
                                        id="wr-quote-vat-rate"
                                        aria-label="Porcentaje de IVA"
                                        inputMode="decimal"
                                        className="h-8 w-20 text-right tabular-nums"
                                        value={vatRateInput}
                                        onChange={(e) => setVatRateInput(e.target.value)}
                                        aria-invalid={invalidVatRate}
                                    />
                                    <span className="text-sm text-muted-foreground">%</span>
                                </div>
                            )}
                        </div>
                        {invalidVatRate && (
                            <p className="text-xs text-destructive">
                                Escribe un porcentaje de IVA mayor a 0 y hasta 100.
                            </p>
                        )}
                        {vatValue != null && vatRate !== null && value != null && (
                            <div className="flex flex-col gap-1 rounded-md border border-border p-3 text-sm">
                                <div className="flex items-baseline justify-between gap-4">
                                    <span className="text-muted-foreground">
                                        IVA ({formatVatRate(vatRate)}%)
                                    </span>
                                    <span className="tabular-nums text-foreground">
                                        {tariffCurrency.format(vatValue)}
                                    </span>
                                </div>
                                <div className="flex items-baseline justify-between gap-4">
                                    <span className="font-medium text-foreground">Total con IVA</span>
                                    <span className="font-semibold tabular-nums text-foreground">
                                        {tariffCurrency.format(round(value + vatValue))}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                    <QuoteContractFields
                        wasteRequest={wasteRequest}
                        client={client}
                        values={contractValues}
                        unifiedContract={unifiedContract}
                        onChange={(patch) => setContractEdits((prev) => ({ ...prev, ...patch }))}
                    />
                    {creditStudyEnabled && isCredit && (
                        <div className="grid gap-3 rounded-lg border border-border p-3">
                            <div className="grid gap-1">
                                <Label>Estado de estudio de crédito</Label>
                                <p className="text-xs text-muted-foreground">
                                    La solicitud es a crédito. El resultado queda guardado en el
                                    cliente y se le informa en el correo de la cotización.
                                </p>
                            </div>
                            {!canRecordStudy ? (
                                <p className="text-sm text-muted-foreground">
                                    No tienes permiso para registrar el estudio de crédito.
                                </p>
                            ) : (
                                <>
                                    <div className="grid gap-2 sm:grid-cols-2">
                                        <Button
                                            type="button"
                                            variant="outline" className={statusBadgeClass(studyStatus === 'APROBADO')}
                                            onClick={() =>
                                                setStudyStatus(
                                                    studyStatus === 'APROBADO' ? '' : 'APROBADO',
                                                )
                                            }
                                        >
                                            <CheckCircle2 />
                                            Aprobar
                                        </Button>
                                        <Button
                                            type="button"
                                            variant={
                                                studyStatus === 'RECHAZADO' ? 'destructive' : 'outline'
                                            }
                                            onClick={() =>
                                                setStudyStatus(
                                                    studyStatus === 'RECHAZADO' ? '' : 'RECHAZADO',
                                                )
                                            }
                                        >
                                            <XCircle />
                                            Rechazar
                                        </Button>
                                    </div>
                                    {studyStatus === 'APROBADO' && (
                                        <div className="grid gap-2">
                                            <Label htmlFor="wr-quote-credit-limit">
                                                Cupo de crédito aprobado
                                            </Label>
                                            <CurrencyInput
                                                id="wr-quote-credit-limit"
                                                value={creditLimit}
                                                onValueChange={setCreditLimit}
                                            />
                                        </div>
                                    )}
                                    {studyStatus === 'RECHAZADO' && (
                                        <div className="grid gap-2">
                                            <Label htmlFor="wr-quote-rejection-reason">
                                                Motivo del rechazo
                                            </Label>
                                            <Textarea
                                                id="wr-quote-rejection-reason"
                                                value={rejectionReason}
                                                onChange={(e) => setRejectionReason(e.target.value)}
                                                maxLength={500}
                                                rows={3}
                                                placeholder="Se le envía al cliente tal cual lo escribas."
                                            />
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                    <div className="grid gap-2">
                        <Label htmlFor="wr-quote-observations">
                            {adjustment !== null ? 'Observaciones (motivo del ajuste)' : 'Observaciones (opcional)'}
                        </Label>
                        <Textarea
                            id="wr-quote-observations"
                            value={observations}
                            onChange={(e) => setObservations(e.target.value)}
                            maxLength={1000}
                            rows={3}
                            aria-invalid={needsObservation}
                        />
                    </div>
                    </fieldset>
                </div>
                {prepare.error && (
                    <div className="shrink-0 border-t px-4 py-3">
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(prepare.error as ApiError).message ?? 'No se pudo preparar la vista previa.'}
                            </AlertDescription>
                        </Alert>
                    </div>
                )}
                <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-b-xl">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <OnlineButton type="submit" disabled={
                            prepare.isPending ||
                            !isValueValid ||
                            studyIncomplete ||
                            needsObservation ||
                            invalidVatRate ||
                            !isOnline
                        }>
                        {prepare.isPending ? 'Preparando vista previa…' : 'Previsualizar'}
                    </OnlineButton>
                </DialogFooter>
            </form>
        </>
    );
}
