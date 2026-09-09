import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { GenerateQuote, WasteRequest } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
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

export function WasteRequestQuoteForm({
    wasteRequest,
    onDone,
}: {
    wasteRequest: WasteRequest;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [value, setValue] = useState<number | null>(wasteRequest.tariffValue);
    const [observations, setObservations] = useState('');

    const isValueValid = value != null && Number.isFinite(value) && value > 0;

    const save = useMutation({
        mutationFn: () => {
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
        if (!isValueValid) return;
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
                        <p className="text-xs text-muted-foreground">
                            Calculado automáticamente a partir de las tarifas y cantidades de la
                            solicitud. Podés ajustarlo antes de confirmar.
                        </p>
                    )}
                </div>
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
                    <Button type="submit" disabled={save.isPending || !isValueValid || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Confirmar'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
