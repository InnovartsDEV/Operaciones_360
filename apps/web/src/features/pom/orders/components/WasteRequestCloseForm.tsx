import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { closeWasteRequestSchema, type WasteRequest } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { schedulingKeys } from '../../../tms/scheduling';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { OnlineButton } from '@/components/OnlineButton';

export function WasteRequestCloseForm({
    wasteRequest,
    onDone,
}: {
    wasteRequest: WasteRequest;
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    const [reason, setReason] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const pendingVehicles = wasteRequest.services.filter(
        (service) => service.status === 'PROGRAMADO' || service.status === 'CONFIRMADO',
    ).length;
    const parsed = closeWasteRequestSchema.safeParse({ reason });
    const reasonError = submitted && !parsed.success ? (parsed.error.issues[0]?.message ?? null) : null;

    const close = useMutation({
        mutationFn: (body: { reason: string }) =>
            apiClient.post<WasteRequest>(`/api/orders/${wasteRequest.id}/close`, body),
        onSuccess: async () => {
            toast.success(`Solicitud ${wasteRequest.folio} cerrada.`);
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey }),
                queryClient.invalidateQueries({ queryKey: ['waste-request', wasteRequest.id] }),
                queryClient.invalidateQueries({ queryKey: schedulingKeys.routeSchedule() }),
            ]);
            onDone();
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setSubmitted(true);
        if (parsed.success) close.mutate(parsed.data);
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Cerrar solicitud {wasteRequest.folio}</DialogTitle>
                <DialogDescription>
                    {pendingVehicles > 0
                        ? `Se cancelarán ${pendingVehicles} ${pendingVehicles === 1 ? 'vehículo programado' : 'vehículos programados'} que aún no salen y las programaciones pendientes del cliente.`
                        : 'La solicitud pasará a cerrada y se cancelarán las programaciones pendientes del cliente.'}
                </DialogDescription>
            </DialogHeader>
            <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
                {close.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(close.error as ApiError).message ?? 'No se pudo cerrar la solicitud.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="close-waste-request-reason">Motivo del cierre</Label>
                    <Textarea
                        id="close-waste-request-reason"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        maxLength={500}
                        aria-invalid={!!reasonError}
                        aria-describedby={reasonError ? 'close-waste-request-reason-error' : undefined}
                    />
                    {reasonError && (
                        <p id="close-waste-request-reason-error" role="alert" className="text-xs text-destructive">
                            {reasonError}
                        </p>
                    )}
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone} disabled={close.isPending}>
                        Volver
                    </Button>
                    <OnlineButton type="submit" variant="destructive" disabled={close.isPending}>
                        {close.isPending ? 'Cerrando…' : 'Cerrar solicitud'}
                    </OnlineButton>
                </DialogFooter>
            </form>
        </>
    );
}
