import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CarteraDecision, WasteRequest } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { Button } from '../../../../components/ui/button';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { OnlineButton } from '@/components/OnlineButton';

export function WasteRequestCarteraDecisionForm({
    wasteRequest,
    decision,
    onDone,
}: {
    wasteRequest: WasteRequest;
    decision: CarteraDecision['decision'];
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [reason, setReason] = useState('');

    const save = useMutation({
        mutationFn: () => {
            const body: CarteraDecision = { decision, reason: reason.trim() };
            return apiClient.patch<WasteRequest>(
                `/api/orders/${wasteRequest.id}/cartera-decision`,
                body,
            );
        },
        onSuccess: async () => {
            toast.success(
                decision === 'APROBAR'
                    ? 'Continuidad aprobada.'
                    : 'Solicitud rechazada.',
            );
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({
                queryKey: ['waste-request', wasteRequest.id],
            });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!reason.trim()) return;
        save.mutate();
    }

    const title = decision === 'APROBAR' ? 'Aprobar continuidad' : 'Rechazar continuidad';

    return (
        <>
            <DialogHeader>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio} — cliente con cartera pendiente. Esta decisión
                    quedará registrada con tu usuario y la fecha.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo registrar la decisión.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="wr-cartera-reason">Observación (obligatoria)</Label>
                    <Textarea
                        id="wr-cartera-reason"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        maxLength={500}
                        rows={4}
                        required
                        placeholder={
                            decision === 'APROBAR'
                                ? 'Ej. Cliente se comprometió a regularizar cartera esta semana.'
                                : 'Ej. Cartera vencida hace más de 90 días, sin acuerdo de pago.'
                        }
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <OnlineButton type="submit" disabled={save.isPending || !reason.trim() || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Confirmar'}
                    </OnlineButton>
                </DialogFooter>
            </form>
        </>
    );
}
