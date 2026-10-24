import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    Client,
    ClientCreditStudyStatus,
    CreditStudyDecision,
    GenerateQuote,
    WasteRequest,
} from '@repo/shared';
import { AlertCircle, CheckCircle2, DollarSign, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { wasteRequestsQueryKey } from './WasteRequestForm';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { CurrencyInput } from '../CurrencyInput';
import { Textarea } from '../ui/textarea';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { useOnlineStatus } from '../../hooks/use-online-status';
import { usePermissions } from '../../lib/permissions';
import { tariffCurrency } from '../../lib/tariffs';
import { useWasteRequestCatalogs } from '../../lib/waste-request-catalogs';
import { Badge } from '../ui/badge';
import { QuoteContractFields } from './QuoteContractFields';
import {
    resolveContractValues,
    toQuoteContract,
    type ContractEdits,
} from '../../lib/quote-contract';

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
}: {
    wasteRequest: WasteRequest;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const canNegotiate = can('wasteRequest', 'negotiateTariff');
    const { data: catalogs } = useWasteRequestCatalogs();
    const pricedItems = wasteRequest.items.filter(
        (item) => item.tarifaResiduoId && item.tariffValue != null,
    );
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
    const { data: client } = useQuery({
        queryKey: ['client', wasteRequest.clientId],
        queryFn: () => apiClient.get<Client>(`/api/clients/${wasteRequest.clientId}`),
    });
    const [contractEdits, setContractEdits] = useState<ContractEdits>({});
    const contractValues = resolveContractValues(wasteRequest, client, contractEdits);
    const contract = toQuoteContract(contractValues);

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
    const canRecordStudy = isCredit && can('client', 'creditStudy');
    const studyIncomplete =
        !!studyStatus &&
        ((studyStatus === 'APROBADO' && !(creditLimit != null && creditLimit > 0)) ||
            (studyStatus === 'RECHAZADO' && !rejectionReason.trim()));

    const isValueValid =
        value != null && Number.isFinite(value) && value > 0 && !invalidUnitValue && !!contract;

    const save = useMutation({
        mutationFn: async () => {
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
            const body: GenerateQuote = {
                value: value as number,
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
            };
            return apiClient.patch<WasteRequest>(
                `/api/waste-requests/${wasteRequest.id}/quote`,
                body,
            );
        },
        onSuccess: async () => {
            toast.success('Cotización registrada.');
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
        if (!isValueValid || studyIncomplete || needsObservation) return;
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                    <DollarSign className='h-4 w-4'/>Generar cotización</DialogTitle>
                <DialogDescription className='text-sm text-muted-foreground'>
                    Folio {wasteRequest.folio} — registra el valor cotizado y los datos del
                    contrato. Al confirmar se generan la cotización y el contrato en PDF y la
                    solicitud pasa a Cotizada.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo registrar la cotización.'}
                        </AlertDescription>
                    </Alert>
                )}
                {(pricedItems.length > 0 || hasVehicleTariff) && (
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
                            {pricedItems.map((item) => {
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
                                                    {item.wasteType?.name ?? 'Residuo'}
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
                                            aria-label={`Valor unitario de ${item.wasteType?.name ?? 'residuo'}`}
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
                        {manualTotal != null && suggestedTotal != null && (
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
                </div>
                <QuoteContractFields
                    wasteRequest={wasteRequest}
                    client={client}
                    values={contractValues}
                    onChange={(patch) => setContractEdits((prev) => ({ ...prev, ...patch }))}
                />
                {isCredit && (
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
                                        variant={studyStatus === 'APROBADO' ? 'default' : 'outline'}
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
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={
                            save.isPending ||
                            !isValueValid ||
                            studyIncomplete ||
                            needsObservation ||
                            !isOnline
                        }>
                        {save.isPending ? 'Generando documentos…' : 'Confirmar'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
