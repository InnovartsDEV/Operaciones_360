import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    WASTE_REQUEST_STATUS_LABEL,
    canReopenWasteRequest,
    WASTE_REQUEST_SYSTEM_ONLY_STATUSES,
    statusAfterReview,
    wasteRequestStatusTransitions,
    type UpdateWasteRequestStatus,
    type WasteRequest,
    type WasteRequestStatus,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { Button } from '../../../../components/ui/button';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../../../../components/ui/select';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { useHasModule } from '../../../../lib/permissions';
import { OnlineButton } from '@/components/OnlineButton';

function isAllowedDestination(wasteRequest: WasteRequest, to: WasteRequestStatus, quotesEnabled: boolean): boolean {
    if (WASTE_REQUEST_SYSTEM_ONLY_STATUSES.includes(to)) return false;
    if (wasteRequest.status === 'CERRADA') return canReopenWasteRequest(wasteRequest.services);
    if (to === 'PROGRAMADA') {
        const fromReview = wasteRequest.status === 'BLOQUEADA' || (!quotesEnabled && wasteRequest.status === 'PENDIENTE');
        return fromReview && wasteRequest.clientSiesaVerified === true;
    }
    if (wasteRequest.status === 'PROGRAMADA' && to === 'PENDIENTE_COTIZACION') {
        return (
            wasteRequest.pendienteDeProgramacion &&
            wasteRequest.services.every((service) => service.status === 'CANCELADO')
        );
    }
    return true;
}

function destinationLabel(wasteRequest: WasteRequest, to: WasteRequestStatus): string {
    if (to === 'PROGRAMADA') return 'Pendiente de programación';
    if (to === 'PENDIENTE_COTIZACION' && wasteRequest.status === 'PROGRAMADA') return 'Volver a cotización';
    if (to === 'PENDIENTE_COTIZACION' && wasteRequest.status === 'RECHAZADA_CLIENTE') {
        return 'Renegociar (pendiente de cotizar)';
    }
    return WASTE_REQUEST_STATUS_LABEL[to];
}

export function WasteRequestStatusForm({
    wasteRequest,
    initialStatus,
    onDone,
}: {
    wasteRequest: WasteRequest;
    initialStatus?: WasteRequestStatus;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [status, setStatus] = useState<WasteRequestStatus | ''>(initialStatus ?? '');
    const [reason, setReason] = useState('');

    const quotesEnabled = useHasModule('QUOTES');
    const destinations = wasteRequestStatusTransitions(wasteRequest.status, { quotesEnabled }).filter((s) =>
        isAllowedDestination(wasteRequest, s, quotesEnabled),
    );
    const reasonRequired = !(wasteRequest.status === 'PENDIENTE' && status === statusAfterReview({ quotesEnabled }));

    const save = useMutation({
        mutationFn: () => {
            const body: UpdateWasteRequestStatus = {
                status: status as WasteRequestStatus,
                ...(reason.trim() ? { reason: reason.trim() } : {}),
            };
            return apiClient.patch<WasteRequest>(
                `/api/orders/${wasteRequest.id}/status`,
                body,
            );
        },
        onSuccess: async () => {
            toast.success('Estado actualizado.');
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({
                queryKey: ['waste-request', wasteRequest.id],
            });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!status) return;
        if (reasonRequired && !reason.trim()) return;
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Cambiar estado</DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio} — actual: {WASTE_REQUEST_STATUS_LABEL[wasteRequest.status]}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo cambiar el estado.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="wr-status">Nuevo estado</Label>
                    <Select
                        value={status || undefined}
                        onValueChange={(value) => setStatus(value as WasteRequestStatus)}
                    >
                        <SelectTrigger id="wr-status" className="w-full">
                            <SelectValue placeholder="Selecciona" />
                        </SelectTrigger>
                        <SelectContent>
                            {destinations.map((s) => (
                                <SelectItem key={s} value={s}>
                                    {destinationLabel(wasteRequest, s)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wr-reason">
                        Motivo{reasonRequired ? ' (obligatorio)' : ' (opcional)'}
                    </Label>
                    <Textarea
                        id="wr-reason"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        maxLength={500}
                        rows={3}
                        required={reasonRequired}
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <OnlineButton
                        type="submit"
                        disabled={
                            !status ||
                            save.isPending ||
                            !isOnline ||
                            (reasonRequired && !reason.trim())
                        }
                    >
                        {save.isPending ? 'Guardando…' : 'Confirmar'}
                    </OnlineButton>
                </DialogFooter>
            </form>
        </>
    );
}
