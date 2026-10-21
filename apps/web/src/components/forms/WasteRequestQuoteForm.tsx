import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
    ClientCreditStudyStatus,
    CreditStudyDecision,
    GenerateQuote,
    WasteRequest,
} from '@repo/shared';
import { AlertCircle, CheckCircle2, XCircle } from 'lucide-react';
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
    const [value, setValue] = useState<number | null>(wasteRequest.tariffValue);
    const [observations, setObservations] = useState('');
    const [studyStatus, setStudyStatus] = useState<ClientCreditStudyStatus | ''>('');
    const [creditLimit, setCreditLimit] = useState<number | null>(null);
    const [rejectionReason, setRejectionReason] = useState('');

    const isCredit = wasteRequest.paymentTerms === 'CREDITO';
    const canRecordStudy = isCredit && !!wasteRequest.clientId && can('client', 'creditStudy');
    const studyIncomplete =
        !!studyStatus &&
        ((studyStatus === 'APROBADO' && !(creditLimit != null && creditLimit > 0)) ||
            (studyStatus === 'RECHAZADO' && !rejectionReason.trim()));

    const isValueValid = value != null && Number.isFinite(value) && value > 0;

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
                ...(observations.trim() ? { observations: observations.trim() } : {}),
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
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!isValueValid || studyIncomplete) return;
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Generar cotización</DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio} — registra el valor cotizado antes de pasar la
                    solicitud a Cotizada.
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
                <div className="grid gap-2">
                    <Label htmlFor="wr-quote-value">Valor cotizado</Label>
                    <CurrencyInput
                        id="wr-quote-value"
                        value={value}
                        onValueChange={setValue}
                        required
                    />
                    {wasteRequest.tariffValue != null && (
                        <div className="flex flex-col gap-1 rounded-md border border-border p-3 text-sm">
                            {wasteRequest.items.map((item, index) =>
                                item.lineValue != null ? (
                                    <div key={index} className="flex items-baseline justify-between gap-4">
                                        <span className="text-muted-foreground">Disposición · ítem {index + 1}</span>
                                        <span className="font-medium text-foreground">
                                            {tariffCurrency.format(item.lineValue)}
                                        </span>
                                    </div>
                                ) : null,
                            )}
                            {wasteRequest.transportValue != null && (
                                <div className="flex items-baseline justify-between gap-4">
                                    <span className="text-muted-foreground">Transporte</span>
                                    <span className="font-medium text-foreground">
                                        {tariffCurrency.format(wasteRequest.transportValue)}
                                    </span>
                                </div>
                            )}
                            <div className="flex items-baseline justify-between gap-4 border-t border-border pt-1">
                                <span className="font-medium text-foreground">Total tarifa</span>
                                <span className="font-semibold text-foreground">
                                    {tariffCurrency.format(wasteRequest.tariffValue)}
                                </span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Calculado automáticamente a partir de las tarifas y cantidades de la
                                solicitud. Podés ajustarlo antes de confirmar.
                            </p>
                        </div>
                    )}
                </div>
                {isCredit && (
                    <div className="grid gap-3 rounded-lg border border-border p-3">
                        <div className="grid gap-1">
                            <Label>Estado de estudio de crédito</Label>
                            <p className="text-xs text-muted-foreground">
                                La solicitud es a crédito. El resultado queda guardado en el
                                cliente y se le informa en el correo de la cotización.
                            </p>
                        </div>
                        {!wasteRequest.clientId ? (
                            <Alert>
                                <AlertCircle />
                                <AlertDescription>
                                    El solicitante aún no está validado en SIESA, así que no hay
                                    cliente al cual asociar el estudio. Valida el cliente primero.
                                </AlertDescription>
                            </Alert>
                        ) : !canRecordStudy ? (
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
                    <Label htmlFor="wr-quote-observations">Observaciones (opcional)</Label>
                    <Textarea
                        id="wr-quote-observations"
                        value={observations}
                        onChange={(e) => setObservations(e.target.value)}
                        maxLength={1000}
                        rows={3}
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isValueValid || studyIncomplete || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Confirmar'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
